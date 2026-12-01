import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTelegramChannel } from '../../src/channels/telegramChannel.js';
import { jsonResponse, quickPolicy } from '../support/doubles.js';

const delivery = {
  user: { userId: 'inquilino.demo' },
  notification: { text: 'Texto del aviso' },
  requestId: 'peticion-1',
  traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
};

function channelAnswering(...answers) {
  const calls = [];
  const channel = createTelegramChannel({
    botUrl: 'http://bot.test/',
    apiKey: 'llave-de-juguete',
    policy: quickPolicy(),
    async fetchImpl(url, options) {
      calls.push({ url, ...options });
      const answer = answers.shift();
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    },
  });
  return { channel, calls };
}

describe('canal de Telegram', () => {
  test('pide al bot el envío con la llave y la correlación', async () => {
    const { channel, calls } = channelAnswering(jsonResponse({ delivered: true }));

    assert.equal(await channel.deliver(delivery), 'sent');

    assert.equal(calls[0].url, 'http://bot.test/messages');
    assert.equal(calls[0].redirect, 'error');
    assert.deepEqual(calls[0].headers, {
      'Content-Type': 'application/json',
      'X-Api-Key': 'llave-de-juguete',
      'X-Client': 'job',
      'X-Request-Id': 'peticion-1',
      traceparent: delivery.traceparent,
    });
    assert.deepEqual(JSON.parse(calls[0].body), {
      userId: 'inquilino.demo',
      text: 'Texto del aviso',
    });
  });

  test('sin chat vinculado no es un error', async () => {
    const { channel } = channelAnswering(jsonResponse({ delivered: false }));

    assert.equal(await channel.deliver(delivery), 'not_linked');
  });

  test('reintenta caídas de red y errores del bot', async () => {
    const { channel, calls } = channelAnswering(
      new TypeError('fetch failed'),
      jsonResponse({}, 503),
      jsonResponse({ delivered: true }),
    );

    assert.equal(await channel.deliver(delivery), 'sent');
    assert.equal(calls.length, 3);
  });

  test('no reintenta una llave rechazada', async () => {
    const { channel, calls } = channelAnswering(jsonResponse({}, 401));

    await assert.rejects(channel.deliver(delivery), /bot respondió 401/);
    assert.equal(calls.length, 1);
  });

  test('una respuesta sin delivered es un fallo', async () => {
    const { channel } = channelAnswering(jsonResponse({}));

    await assert.rejects(channel.deliver(delivery), /sin el campo delivered/);
  });
});
