import { setTimeout as sleep } from 'node:timers/promises';
import { DeleteMessageCommand, ReceiveMessageCommand } from '@aws-sdk/client-sqs';
import { traceIdOf } from '../observability/correlation.js';
import { parseEnvelope } from './envelope.js';

function reasonsOf(error) {
  return error instanceof AggregateError
    ? error.errors.flatMap(reasonsOf)
    : [error.message];
}

export function createConsumer({
  sqs,
  queueUrl,
  handle,
  logger,
  metrics,
  waitTimeSeconds = 20,
  visibilityTimeoutSeconds = 60,
  errorDelayMs = 5000,
}) {
  const shutdown = new AbortController();
  let running = Promise.resolve();

  async function processMessage(message) {
    const context = {
      messageId: message.MessageId,
      receiveCount: Number(message.Attributes?.ApproximateReceiveCount ?? 1),
    };
    try {
      const event = parseEnvelope(message.Body);
      Object.assign(context, {
        eventId: event.eventId,
        eventType: event.eventType,
        requestId: event.requestId,
        traceId: traceIdOf(event.traceparent),
      });
      const result = await handle(event);
      await sqs.send(new DeleteMessageCommand({
        QueueUrl: queueUrl,
        ReceiptHandle: message.ReceiptHandle,
      }));
      metrics.messages.inc({ result });
      logger.info('Mensaje atendido', { ...context, result });
    } catch (error) {
      metrics.messages.inc({ result: 'failed' });
      logger.error('Mensaje con error, queda en la cola', { ...context, reasons: reasonsOf(error) });
    }
  }

  async function pollOnce() {
    const { Messages: messages = [] } = await sqs.send(new ReceiveMessageCommand({
      QueueUrl: queueUrl,
      MaxNumberOfMessages: 1,
      WaitTimeSeconds: waitTimeSeconds,
      VisibilityTimeout: visibilityTimeoutSeconds,
      MessageSystemAttributeNames: ['ApproximateReceiveCount'],
    }), { abortSignal: shutdown.signal });
    for (const message of messages) {
      await processMessage(message);
    }
  }

  async function run() {
    while (!shutdown.signal.aborted) {
      try {
        await pollOnce();
      } catch (error) {
        if (!shutdown.signal.aborted) {
          logger.error('No se pudo leer la cola', { reasons: reasonsOf(error) });
          await sleep(errorDelayMs, undefined, { signal: shutdown.signal }).catch(() => {});
        }
      }
    }
  }

  return {
    pollOnce,
    start() {
      running = run();
    },
    async stop() {
      shutdown.abort();
      await running;
    },
  };
}
