import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createLldapDirectory } from '../../src/recipients/lldapDirectory.js';
import { jsonResponse, quickPolicy } from '../support/doubles.js';

const found = (user) => jsonResponse({ data: { user } });
const graphqlError = (message) => jsonResponse({ data: null, errors: [{ message }] });
const person = { email: 'inquilino.demo@techo.test', displayName: 'Ines Imaginaria' };

function directoryAnswering(answer, login = () => jsonResponse({ token: 'sesion' })) {
  const calls = [];
  const directory = createLldapDirectory({
    baseUrl: 'http://lldap.test/',
    username: 'admin',
    password: 'clave-de-juguete',
    policy: quickPolicy(),
    async fetchImpl(url, options) {
      calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
      return url.endsWith('/auth/simple/login') ? login(calls) : answer(calls);
    },
  });
  const logins = () => calls.filter(({ url }) => url.endsWith('/login')).length;
  return { directory, calls, logins };
}

describe('directorio lldap', () => {
  test('consulta por uid con una sesión que reutiliza', async () => {
    const { directory, calls, logins } = directoryAnswering(() => found(person));

    const user = await directory.findUser('inquilino.demo');
    await directory.findUser('inquilino.demo');

    assert.deepEqual(user, {
      userId: 'inquilino.demo',
      name: 'Ines Imaginaria',
      email: 'inquilino.demo@techo.test',
    });
    assert.equal(logins(), 1);
    assert.equal(calls[1].url, 'http://lldap.test/api/graphql');
    assert.equal(calls[1].headers.Authorization, 'Bearer sesion');
    assert.deepEqual(calls[1].body.variables, { userId: 'inquilino.demo' });
  });

  test('un usuario inexistente es nulo', async () => {
    const { directory } = directoryAnswering(() => graphqlError('Entity not found: `nadie.demo`'));

    assert.equal(await directory.findUser('nadie.demo'), null);
  });

  test('otro error de GraphQL no se confunde con un usuario inexistente', async () => {
    const { directory } = directoryAnswering(() => graphqlError('Database error'));

    await assert.rejects(directory.findUser('inquilino.demo'), /no pudo resolver/);
  });

  test('renueva la sesión una vez cuando vence', async () => {
    let queries = 0;
    const { directory, logins } = directoryAnswering(() => {
      queries += 1;
      return queries === 1 ? jsonResponse({}, 401) : found(person);
    });

    assert.equal((await directory.findUser('inquilino.demo')).name, 'Ines Imaginaria');
    assert.equal(logins(), 2);
  });

  test('un login fallido no deja guardada la sesión', async () => {
    let attempts = 0;
    const { directory } = directoryAnswering(() => found(person), () => {
      attempts += 1;
      return attempts === 1 ? jsonResponse({}, 401) : jsonResponse({ token: 'sesion' });
    });

    await assert.rejects(directory.findUser('inquilino.demo'), /respondió 401/);
    assert.ok(await directory.findUser('inquilino.demo'));
  });

  test('descarta una dirección que no parece correo y usa el uid como nombre', async () => {
    const { directory } = directoryAnswering(
      () => found({ email: 'uno@techo.test, otro@techo.test', displayName: '' }),
    );

    assert.deepEqual(await directory.findUser('x.demo'), {
      userId: 'x.demo',
      name: 'x.demo',
      email: null,
    });
  });

  test('reintenta una respuesta ilegible', async () => {
    let queries = 0;
    const { directory } = directoryAnswering(() => {
      queries += 1;
      return queries === 1 ? new Response('<html>') : found(person);
    });

    assert.ok(await directory.findUser('inquilino.demo'));
    assert.equal(queries, 2);
  });
});
