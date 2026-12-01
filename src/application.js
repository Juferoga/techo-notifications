import { SQSClient } from '@aws-sdk/client-sqs';
import pg from 'pg';
import { createEmailChannel, createSmtpTransport } from './channels/emailChannel.js';
import { createTelegramChannel } from './channels/telegramChannel.js';
import { createConsumer } from './events/consumer.js';
import { createHttpApp } from './http/server.js';
import { createNotificationHandler } from './notifications/notificationHandler.js';
import { createLogger } from './observability/logger.js';
import { createMetrics } from './observability/metrics.js';
import { createProcessedEventStore } from './persistence/processedEvents.js';
import { createLldapDirectory } from './recipients/lldapDirectory.js';
import { createDependencyPolicy } from './resilience/policies.js';

const DATABASE_TIMEOUT_MS = 3000;

function createPool({ host, port, database, user, password }) {
  return new pg.Pool({
    host,
    port,
    database,
    user,
    password,
    max: 5,
    connectionTimeoutMillis: DATABASE_TIMEOUT_MS,
    query_timeout: DATABASE_TIMEOUT_MS,
  });
}

export function createApplication(config, overrides = {}) {
  const logger = overrides.logger ?? createLogger();
  const metrics = createMetrics();
  const sqs = overrides.sqs
    ?? new SQSClient({ region: config.queue.region, endpoint: config.queue.endpoint });
  const pool = overrides.pool ?? createPool(config.database);
  const transport = overrides.transport ?? createSmtpTransport(config.mail);

  pool.on('error', (error) => {
    logger.error('Se perdió una conexión inactiva con la base de datos', { reason: error.message });
  });

  const policyFor = (dependency) => createDependencyPolicy({
    onCircuitChange: (isOpen) => {
      metrics.circuitOpen.set({ dependency }, isOpen ? 1 : 0);
      logger.warn(isOpen ? 'Circuito abierto' : 'Circuito cerrado', { dependency });
    },
  });

  const handle = createNotificationHandler({
    store: createProcessedEventStore({ pool, schema: config.database.schema }),
    directory: createLldapDirectory({
      baseUrl: config.directory.url,
      username: config.directory.username,
      password: config.directory.password,
      policy: policyFor('lldap'),
    }),
    channels: [
      createEmailChannel({ transport, from: config.mail.from, policy: policyFor('smtp') }),
      createTelegramChannel({
        botUrl: config.bot.url,
        apiKey: config.bot.apiKey,
        policy: policyFor('bot'),
      }),
    ],
    logger,
    metrics,
  });

  const consumer = createConsumer({ sqs, queueUrl: config.queue.url, handle, logger, metrics });
  const httpApp = createHttpApp({ registry: metrics.registry, logger });
  let server;

  return {
    start() {
      server = httpApp.listen(config.port, () => {
        logger.info('Servicio iniciado', {
          port: server.address().port,
          environment: config.environment,
        });
      });
      consumer.start();
      return server;
    },
    async stop() {
      await consumer.stop();
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      transport.close();
      sqs.destroy();
      logger.info('Servicio detenido');
    },
  };
}
