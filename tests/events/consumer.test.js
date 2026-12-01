import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { describe, test } from 'node:test';
import { DeleteMessageCommand, ReceiveMessageCommand } from '@aws-sdk/client-sqs';
import { createConsumer } from '../../src/events/consumer.js';
import { createMetrics } from '../../src/observability/metrics.js';
import { silentLogger } from '../support/doubles.js';
import { envelopeOf } from '../support/events.js';

const message = (body) => ({
  MessageId: 'm-1',
  ReceiptHandle: 'recibo-1',
  Body: body,
  Attributes: { ApproximateReceiveCount: '2' },
});

const validMessage = () => message(JSON.stringify(envelopeOf('receipt.ready')));

function queueWith(...batches) {
  const signals = new EventEmitter();
  const received = [];
  const deleted = [];
  return {
    signals,
    received,
    deleted,
    async send(command, options) {
      if (command instanceof DeleteMessageCommand) {
        deleted.push(command.input.ReceiptHandle);
        return {};
      }
      assert.ok(command instanceof ReceiveMessageCommand);
      received.push(command.input);
      const batch = batches.shift();
      if (batch instanceof Error) {
        throw batch;
      }
      if (batch) {
        return { Messages: batch };
      }
      signals.emit('idle');
      await once(options.abortSignal, 'abort');
      throw new Error('aborted');
    },
  };
}

function consumerFor(sqs, handle, logger = silentLogger) {
  return createConsumer({
    sqs,
    handle,
    logger,
    queueUrl: 'http://cola.test/notificaciones',
    metrics: createMetrics(),
    errorDelayMs: 1,
  });
}

describe('consumo de la cola', () => {
  for (const result of ['processed', 'duplicate']) {
    test(`borra el mensaje cuando el resultado es ${result}`, async () => {
      const sqs = queueWith([validMessage()]);

      await consumerFor(sqs, async () => result).pollOnce();

      assert.deepEqual(sqs.deleted, ['recibo-1']);
      assert.equal(sqs.received[0].MaxNumberOfMessages, 1);
      assert.equal(sqs.received[0].WaitTimeSeconds, 20);
      assert.equal(sqs.received[0].VisibilityTimeout, 60);
    });
  }

  test('no borra un mensaje que falla y registra las causas', async () => {
    const errors = [];
    const sqs = queueWith([validMessage()]);
    const failing = async () => {
      throw new AggregateError([new AggregateError([new Error('bot respondió 503')])]);
    };

    await consumerFor(sqs, failing, { ...silentLogger, error: (_, fields) => errors.push(fields) })
      .pollOnce();

    assert.deepEqual(sqs.deleted, []);
    assert.deepEqual(errors[0].reasons, ['bot respondió 503']);
    assert.equal(errors[0].receiveCount, 2);
  });

  test('no borra un mensaje ilegible, así termina en la cola de mensajes muertos', async () => {
    const sqs = queueWith([message('no es json')]);

    await consumerFor(sqs, async () => assert.fail('no debe llegar al manejador')).pollOnce();

    assert.deepEqual(sqs.deleted, []);
  });

  test('sigue leyendo tras un error de la cola y se detiene durante la espera larga', async () => {
    const sqs = queueWith(new Error('cola no disponible'), [validMessage()]);
    const consumer = consumerFor(sqs, async () => 'processed');
    const idle = once(sqs.signals, 'idle');

    consumer.start();
    await idle;
    await consumer.stop();

    assert.deepEqual(sqs.deleted, ['recibo-1']);
    assert.equal(sqs.received.length, 3);
  });
});
