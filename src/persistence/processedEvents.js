export function createProcessedEventStore({ pool, schema }) {
  const table = `"${schema}".processed_events`;
  return {
    async findProcessed(ids) {
      const { rows } = await pool.query(
        `SELECT event_id FROM ${table} WHERE event_id = ANY($1::uuid[])`,
        [ids],
      );
      return new Set(rows.map((row) => row.event_id));
    },
    async markProcessed(id) {
      await pool.query(
        `INSERT INTO ${table} (event_id, processed_at) VALUES ($1, now()) ON CONFLICT (event_id) DO NOTHING`,
        [id],
      );
    },
  };
}
