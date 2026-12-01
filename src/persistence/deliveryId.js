import { createHash } from 'node:crypto';

const DELIVERY_NAMESPACE = 'b3a1f0c2-7d4e-4a59-9c1b-2f6e8d0a5c37';

export function uuidV5(name, namespace) {
  const bytes = createHash('sha1')
    .update(Buffer.from(namespace.replaceAll('-', ''), 'hex'))
    .update(name, 'utf8')
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

export function deliveryIdOf(eventId, userId, channel) {
  return uuidV5(JSON.stringify([eventId, userId, channel]), DELIVERY_NAMESPACE);
}
