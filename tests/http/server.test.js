import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { after, before, describe, test } from 'node:test';
import { createHttpApp } from '../../src/http/server.js';
import { createMetrics } from '../../src/observability/metrics.js';
import { silentLogger } from '../support/doubles.js';

async function serve(registry, logger = silentLogger) {
  const server = createHttpApp({ registry, logger }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

describe('HTTP', () => {
  let service;

  before(async () => {
    service = await serve(createMetrics().registry);
  });

  after(() => service.server.close());

  test('/health responde UP y devuelve el X-Request-Id válido', async () => {
    const response = await fetch(`${service.url}/health`, {
      headers: { 'X-Request-Id': 'abc-123' },
    });

    assert.deepEqual(await response.json(), { status: 'UP' });
    assert.equal(response.headers.get('x-request-id'), 'abc-123');
  });

  test('/metrics usa el formato de Prometheus', async () => {
    const response = await fetch(`${service.url}/metrics`);

    assert.match(response.headers.get('content-type'), /^text\/plain; version=0\.0\.4/);
    assert.match(await response.text(), /# TYPE techo_notifications_messages_total counter/);
  });

  test('cualquier otra ruta es un problema 404 con un X-Request-Id nuevo', async () => {
    const response = await fetch(`${service.url}/messages`, {
      method: 'POST',
      headers: { 'X-Request-Id': 'no válido' },
    });
    const problem = await response.json();

    assert.equal(response.status, 404);
    assert.match(response.headers.get('content-type'), /^application\/problem\+json/);
    assert.equal(problem.code, 'NOT_FOUND');
    assert.equal(problem.requestId, response.headers.get('x-request-id'));
    assert.match(problem.requestId, /^[0-9a-f-]{36}$/);
  });

  test('/error es una ruta desconocida', async () => {
    const response = await fetch(`${service.url}/error`);

    assert.equal(response.status, 404);
    assert.match(response.headers.get('content-type'), /^application\/problem\+json/);
    assert.equal((await response.json()).code, 'NOT_FOUND');
  });

  test('registra una línea por petición, sin datos de ella, y omite salud y métricas', async () => {
    const lines = [];
    const written = new EventEmitter();
    const logged = await serve(createMetrics().registry, {
      ...silentLogger,
      info(message, fields) {
        lines.push(fields);
        written.emit('line');
      },
    });
    const request = async (path, options) => (await fetch(`${logged.url}${path}`, options)).text();

    await request('/health');
    await request('/metrics');
    const firstLine = once(written, 'line');
    await request('/usuarios/inquilino.demo@techo.test?token=secreto', {
      method: 'POST',
      headers: { 'X-Request-Id': 'abc-123', 'Remote-Email': 'inquilino.demo@techo.test' },
      body: 'cuerpo privado',
    });
    await firstLine;
    const secondLine = once(written, 'line');
    await request('/health', { method: 'POST', headers: { 'X-Request-Id': 'def-456' } });
    await secondLine;
    logged.server.close();

    assert.ok(lines.every(({ durationMs }) => Number.isInteger(durationMs) && durationMs >= 0));
    assert.deepEqual(lines.map(({ durationMs, ...fields }) => fields), [
      { requestId: 'abc-123', method: 'POST', route: 'unmatched', status: 404 },
      { requestId: 'def-456', method: 'POST', route: 'unmatched', status: 404 },
    ]);
  });

  test('un fallo inesperado no revela detalles', async () => {
    const broken = await serve({ metrics: async () => { throw new Error('dato interno'); } });

    const response = await fetch(`${broken.url}/metrics`);
    const body = await response.text();
    broken.server.close();

    assert.equal(response.status, 500);
    assert.match(body, /INTERNAL_ERROR/);
    assert.doesNotMatch(body, /dato interno/);
  });
});
