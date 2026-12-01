import { childTraceparent, resolveRequestId } from '../observability/correlation.js';
import { eventCatalog } from './eventCatalog.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUPPORTED_VERSION = 1;

export class InvalidEventError extends Error {
  name = 'InvalidEventError';
}

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const validators = {
  userId: (value) => typeof value === 'string' && /^[!-+\x2D-~]{1,128}$/.test(value),
  text: (value) => typeof value === 'string' && value.trim() !== '',
  money: (value) => Number.isSafeInteger(value) && value >= 0,
  integer: (value) => Number.isSafeInteger(value),
  date: isCalendarDate,
  instant: (value) => typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T.+(Z|[+-]\d{2}:\d{2})$/.test(value)
    && !Number.isNaN(Date.parse(value)),
  period: (value) => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value),
};

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(body) {
  try {
    return JSON.parse(body);
  } catch {
    throw new InvalidEventError('El mensaje no es JSON válido');
  }
}

export function parseEnvelope(body) {
  const envelope = parseJson(body);
  if (!isObject(envelope) || !isObject(envelope.data)) {
    throw new InvalidEventError('El mensaje no tiene la forma del sobre de evento');
  }
  const { eventId, eventType, version, data } = envelope;
  if (typeof eventId !== 'string' || !UUID.test(eventId)) {
    throw new InvalidEventError('El eventId no es un UUID');
  }
  const definition = eventCatalog.get(eventType);
  if (!definition) {
    throw new InvalidEventError('El tipo de evento no está soportado');
  }
  if (version !== SUPPORTED_VERSION) {
    throw new InvalidEventError('La versión del evento no está soportada');
  }
  const invalid = Object.entries(definition.fields)
    .filter(([field, type]) => !validators[type](data[field]))
    .map(([field]) => field);
  if (invalid.length > 0) {
    throw new InvalidEventError(`Campos inválidos en ${eventType}: ${invalid.join(', ')}`);
  }
  return {
    eventId: eventId.toLowerCase(),
    eventType,
    data,
    requestId: resolveRequestId(envelope.requestId),
    traceparent: childTraceparent(envelope.traceparent),
  };
}
