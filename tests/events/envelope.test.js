import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { InvalidEventError, parseEnvelope } from '../../src/events/envelope.js';
import { envelopeOf, sampleData } from '../support/events.js';

const parse = (envelope) => parseEnvelope(JSON.stringify(envelope));

describe('sobre de evento', () => {
  test('normaliza el eventId y continúa la traza con un tramo nuevo', () => {
    const event = parse(envelopeOf('receipt.ready', {
      eventId: '6F1C2A9E-3B7D-4C51-8A42-9D0E5F7B1C23',
    }));

    assert.equal(event.eventId, '6f1c2a9e-3b7d-4c51-8a42-9d0e5f7b1c23');
    assert.equal(event.requestId, 'peticion-de-prueba');
    assert.match(event.traceparent, /^00-4bf92f3577b34da6a3ce929d0e0e4736-[0-9a-f]{16}-01$/);
    assert.doesNotMatch(event.traceparent, /00f067aa0ba902b7/);
  });

  test('reemplaza una correlación inválida sin descartar el evento', () => {
    const event = parse(envelopeOf('receipt.ready', {
      requestId: 'con espacios',
      traceparent: 'basura',
    }));

    assert.match(event.requestId, /^[0-9a-f-]{36}$/);
    assert.match(event.traceparent, /^00-[0-9a-f]{32}-[0-9a-f]{16}-00$/);
  });

  const withData = (type, change) => envelopeOf(type, { data: { ...sampleData[type], ...change } });
  const rejected = {
    'texto que no es JSON': '{',
    'JSON que no es un objeto': 'null',
    'eventId que no es UUID': envelopeOf('receipt.ready', { eventId: '123' }),
    'tipo desconocido': envelopeOf('receipt.ready', { eventType: 'toString' }),
    'versión no soportada': envelopeOf('receipt.ready', { version: 2 }),
    'data ausente': envelopeOf('receipt.ready', { data: null }),
    'asignación sin técnico': withData('maintenance.assigned', { technicianUserId: null }),
    'usuario con coma': withData('receipt.ready', { tenantUserId: 'a,b' }),
    'dinero con decimales': withData('invoice.issued', { totalAmount: 10.5 }),
    'fecha imposible': withData('invoice.issued', { dueDate: '2026-02-30' }),
    'periodo inválido': withData('invoice.issued', { period: '2026-13' }),
    'instante sin zona': withData('payment.registered', { paidAt: '2026-12-01T10:00:00' }),
  };

  for (const [name, input] of Object.entries(rejected)) {
    test(`rechaza ${name}`, () => {
      const body = typeof input === 'string' ? input : JSON.stringify(input);

      assert.throws(() => parseEnvelope(body), InvalidEventError);
    });
  }

  test('acepta un técnico nulo cuando el evento no lo necesita', () => {
    const event = parse(withData('maintenance.created', { technicianUserId: null }));

    assert.equal(event.eventType, 'maintenance.created');
  });
});
