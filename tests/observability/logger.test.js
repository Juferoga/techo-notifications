import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLogger } from '../../src/observability/logger.js';

test('escribe una línea JSON por registro con nivel y campos', () => {
  const lines = [];
  const logger = createLogger((line) => lines.push(line));

  logger.info('uno');
  logger.warn('dos', { eventId: 'e-1' });
  logger.error('tres');

  const entries = lines.map((line) => JSON.parse(line));
  assert.deepEqual(entries.map(({ level }) => level), ['INFO', 'WARN', 'ERROR']);
  assert.equal(entries[1].eventId, 'e-1');
  assert.equal(entries[1].service, 'notifications');
  assert.ok(lines.every((line) => line.endsWith('\n')));
});
