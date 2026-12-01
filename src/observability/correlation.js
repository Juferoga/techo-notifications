import { randomBytes, randomUUID } from 'node:crypto';

const REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;
const TRACEPARENT = /^00-(?!0{32})([0-9a-f]{32})-(?!0{16})[0-9a-f]{16}-([0-9a-f]{2})$/;

export function resolveRequestId(value) {
  return typeof value === 'string' && REQUEST_ID.test(value) ? value : randomUUID();
}

export function childTraceparent(value) {
  const match = typeof value === 'string' ? TRACEPARENT.exec(value) : null;
  const traceId = match ? match[1] : randomBytes(16).toString('hex');
  const flags = match ? match[2] : '00';
  return `00-${traceId}-${randomBytes(8).toString('hex')}-${flags}`;
}

export function traceIdOf(traceparent) {
  return traceparent.split('-')[1];
}
