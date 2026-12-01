import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { createApplication } from '../src/application.js';
import { loadConfig } from '../src/config.js';
import { recordingTransport, silentLogger } from './support/doubles.js';
import { environment } from './support/environment.js';
import { envelopeOf } from './support/events.js';

async function startDependencies(botMessages) {
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) {
      body += chunk;
    }
    const answers = {
      '/auth/simple/login': () => ({ token: 'sesion' }),
      '/api/graphql': () => ({
        data: { user: { email: 'inquilino.demo@techo.test', displayName: 'Ines Imaginaria' } },
      }),
      '/messages': () => {
        botMessages.push(JSON.parse(body));
        return { delivered: true };
      },
    };
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(answers[request.url]()));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

test('la aplicación armada consume un evento, avisa y se detiene limpia', async () => {
  const botMessages = [];
  const dependencies = await startDependencies(botMessages);
  const transport = recordingTransport();
  const marked = [];
  let poolEnded = false;
  let deleted;
  const wasDeleted = new Promise((resolve) => { deleted = resolve; });
  let pending = [{ ReceiptHandle: 'r-1', Body: JSON.stringify(envelopeOf('receipt.ready')) }];

  const application = createApplication(
    loadConfig({ ...environment, BOT_URL: dependencies.url, LDAP_GRAPHQL_URL: dependencies.url }),
    {
      logger: silentLogger,
      transport,
      pool: {
        on() {},
        async query(sql, values) {
          if (sql.startsWith('INSERT')) {
            marked.push(values[0]);
          }
          return { rows: [] };
        },
        async end() { poolEnded = true; },
      },
      sqs: {
        destroy() {},
        async send(command, options) {
          if (command instanceof DeleteMessageCommand) {
            deleted();
            return {};
          }
          if (pending.length > 0) {
            return { Messages: pending.splice(0) };
          }
          await once(options.abortSignal, 'abort');
          throw new Error('aborted');
        },
      },
    },
  );

  const server = application.start();
  await once(server, 'listening');
  await wasDeleted;
  const health = await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.equal(health.status, 200);
  await application.stop();
  dependencies.server.close();

  assert.equal(transport.sent.length, 1);
  assert.equal(botMessages.length, 1);
  assert.equal(marked.length, 3);
  assert.ok(poolEnded && transport.closed);
});
