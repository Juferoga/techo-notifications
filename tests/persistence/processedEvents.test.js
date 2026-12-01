import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createProcessedEventStore } from '../../src/persistence/processedEvents.js';

function poolReturning(rows) {
  const queries = [];
  return {
    queries,
    async query(sql, values) {
      queries.push({ sql, values });
      return { rows };
    },
  };
}

describe('registro de eventos procesados', () => {
  test('consulta varios identificadores en el esquema configurado', async () => {
    const pool = poolReturning([{ event_id: 'a' }]);
    const store = createProcessedEventStore({ pool, schema: 'notifications' });

    assert.deepEqual(await store.findProcessed(['a', 'b']), new Set(['a']));

    assert.match(pool.queries[0].sql, /FROM "notifications"\.processed_events/);
    assert.deepEqual(pool.queries[0].values, [['a', 'b']]);
  });

  test('marcar dos veces no es un error', async () => {
    const pool = poolReturning([]);

    await createProcessedEventStore({ pool, schema: 'notifications' }).markProcessed('a');

    assert.match(pool.queries[0].sql, /ON CONFLICT \(event_id\) DO NOTHING/);
    assert.deepEqual(pool.queries[0].values, ['a']);
  });
});
