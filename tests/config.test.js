import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadConfig } from '../src/config.js';
import { environment } from './support/environment.js';

describe('configuración', () => {
  test('acepta el entorno local y deja SMTP sin credenciales', () => {
    const config = loadConfig(environment);

    assert.equal(config.database.port, 5432);
    assert.equal(config.mail.user, undefined);
    assert.equal(config.queue.endpoint, 'http://queue:9324');
  });

  test('en AWS no hace falta SQS_ENDPOINT', () => {
    assert.equal(loadConfig({ ...environment, SQS_ENDPOINT: '' }).queue.endpoint, undefined);
  });

  const invalid = {
    'una variable ausente': [{ BOT_URL: '' }, /Faltan variables de entorno: BOT_URL/],
    'un puerto que no es número': [{ SMTP_PORT: 'correo' }, /SMTP_PORT/],
    'un esquema que no es identificador': [{ DB_SCHEMA: 'x"; drop' }, /DB_SCHEMA/],
    'un usuario SMTP sin clave': [{ SMTP_USER: 'usuario' }, /SMTP_USER y SMTP_PASSWORD/],
  };

  for (const [name, [change, message]] of Object.entries(invalid)) {
    test(`rechaza ${name}`, () => {
      assert.throws(() => loadConfig({ ...environment, ...change }), message);
    });
  }
});
