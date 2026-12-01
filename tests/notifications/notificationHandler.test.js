import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createEmailChannel } from '../../src/channels/emailChannel.js';
import { createTelegramChannel } from '../../src/channels/telegramChannel.js';
import { parseEnvelope } from '../../src/events/envelope.js';
import { createNotificationHandler } from '../../src/notifications/notificationHandler.js';
import { createMetrics } from '../../src/observability/metrics.js';
import {
  directoryOf,
  inMemoryStore,
  jsonResponse,
  quickPolicy,
  recordingTransport,
  silentLogger,
} from '../support/doubles.js';
import { envelopeOf, sampleData } from '../support/events.js';

const TENANT = 'inquilino.demo';
const OWNER = 'propietario.demo';
const TECHNICIAN = 'tecnico.demo';

const eventOf = (type, overrides) => parseEnvelope(JSON.stringify(envelopeOf(type, overrides)));

function setup({ directory = directoryOf(TENANT, OWNER, TECHNICIAN) } = {}) {
  const transport = recordingTransport();
  const bot = { messages: [], status: 200 };
  const store = inMemoryStore();
  const metrics = createMetrics();
  const handle = createNotificationHandler({
    store,
    directory,
    channels: [
      createEmailChannel({ transport, from: 'avisos@techo.test', policy: quickPolicy() }),
      createTelegramChannel({
        botUrl: 'http://bot.test',
        apiKey: 'llave-de-juguete',
        policy: quickPolicy({ failuresToOpen: 100 }),
        async fetchImpl(url, { body }) {
          if (bot.status !== 200) {
            return jsonResponse({}, bot.status);
          }
          bot.messages.push(JSON.parse(body));
          return jsonResponse({ delivered: true });
        },
      }),
    ],
    logger: silentLogger,
    metrics,
  });
  const mailedTo = () => transport.sent.map((mail) => mail.to.address.split('@')[0]).sort();
  const messagedTo = () => bot.messages.map((message) => message.userId).sort();
  return { handle, transport, bot, store, metrics, mailedTo, messagedTo };
}

describe('destinatarios por evento', () => {
  const expected = {
    'lease.created': [TENANT, OWNER],
    'invoice.issued': [TENANT],
    'invoice.overdue': [TENANT],
    'payment.registered': [TENANT, OWNER],
    'receipt.ready': [TENANT],
    'maintenance.created': [OWNER],
    'maintenance.assigned': [TECHNICIAN, TENANT],
    'maintenance.closed': [TENANT, OWNER],
    'rent.reminder-due': [TENANT],
  };

  for (const [eventType, users] of Object.entries(expected)) {
    test(`${eventType} avisa por correo y Telegram a quien corresponde`, async () => {
      const context = setup();

      assert.equal(await context.handle(eventOf(eventType)), 'processed');

      assert.deepEqual(context.mailedTo(), [...users].sort());
      assert.deepEqual(context.messagedTo(), [...users].sort());
    });
  }

  test('una persona con dos papeles recibe un solo aviso', async () => {
    const context = setup();

    await context.handle(eventOf('lease.created', {
      data: { ...sampleData['lease.created'], ownerUserId: TENANT },
    }));

    assert.deepEqual(context.mailedTo(), [TENANT]);
  });
});

describe('idempotencia y reintentos', () => {
  test('un eventId ya procesado no envía nada', async () => {
    const context = setup();
    await context.handle(eventOf('payment.registered'));

    assert.equal(await context.handle(eventOf('payment.registered')), 'duplicate');

    assert.equal(context.transport.sent.length, 2);
    assert.equal(context.bot.messages.length, 2);
  });

  test('si falla solo Telegram, el reintento no repite el correo', async () => {
    const context = setup();
    const event = eventOf('payment.registered');
    context.bot.status = 503;

    await assert.rejects(context.handle(event), AggregateError);
    assert.equal(context.transport.sent.length, 2);
    assert.equal(context.store.ids.has(event.eventId), false);

    context.bot.status = 200;
    assert.equal(await context.handle(event), 'processed');

    assert.equal(context.transport.sent.length, 2);
    assert.deepEqual(context.messagedTo(), [TENANT, OWNER]);
    assert.equal(context.store.ids.has(event.eventId), true);
  });

  test('el fallo de un destinatario no frena al otro y solo se repite lo pendiente', async () => {
    const context = setup();
    const event = eventOf('lease.created');
    context.transport.failures.push(Object.assign(new Error('rechazado'), { responseCode: 550 }));

    await assert.rejects(context.handle(event), AggregateError);
    assert.equal(context.transport.sent.length, 1);
    assert.equal(context.bot.messages.length, 2);

    await context.handle(event);

    assert.deepEqual(context.mailedTo(), [TENANT, OWNER]);
    assert.equal(context.bot.messages.length, 2);
  });

  test('un destinatario inexistente se omite y el evento queda procesado', async () => {
    const context = setup({ directory: directoryOf(TENANT) });

    assert.equal(await context.handle(eventOf('lease.created')), 'processed');

    assert.deepEqual(context.mailedTo(), [TENANT]);
    assert.deepEqual(context.messagedTo(), [TENANT]);
    assert.match(await context.metrics.registry.metrics(), /result="unknown_recipient"\} 1/);
  });

  test('sin correo en el directorio igual avisa por Telegram', async () => {
    const context = setup({
      directory: { findUser: async (userId) => ({ userId, name: 'Sin Correo', email: null }) },
    });

    assert.equal(await context.handle(eventOf('receipt.ready')), 'processed');

    assert.equal(context.transport.sent.length, 0);
    assert.deepEqual(context.messagedTo(), [TENANT]);
  });

  test('si el directorio falla, el evento queda pendiente sin envíos', async () => {
    const context = setup({
      directory: { findUser: async () => { throw new Error('lldap caído'); } },
    });

    await assert.rejects(context.handle(eventOf('receipt.ready')), AggregateError);

    assert.equal(context.store.ids.size, 0);
  });
});
