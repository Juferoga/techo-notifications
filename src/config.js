const REQUIRED = [
  'APP_ENV',
  'PORT',
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_SCHEMA',
  'DB_USER',
  'DB_PASSWORD',
  'AWS_REGION',
  'QUEUE_NOTIFICATIONS_URL',
  'SMTP_HOST',
  'SMTP_PORT',
  'MAIL_FROM',
  'BOT_URL',
  'API_KEY_BOT',
  'LDAP_GRAPHQL_URL',
  'LDAP_ADMIN_USER',
  'LDAP_ADMIN_PASSWORD',
];

const SQL_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

function readPort(env, name) {
  const port = Number(env[name]);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`La variable ${name} debe ser un puerto válido`);
  }
  return port;
}

export function loadConfig(env) {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Faltan variables de entorno: ${missing.join(', ')}`);
  }
  if (!SQL_IDENTIFIER.test(env.DB_SCHEMA)) {
    throw new Error('La variable DB_SCHEMA debe ser un nombre de esquema válido');
  }
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
    throw new Error('Define SMTP_USER y SMTP_PASSWORD juntas, o ninguna de las dos');
  }
  return {
    environment: env.APP_ENV,
    port: readPort(env, 'PORT'),
    database: {
      host: env.DB_HOST,
      port: readPort(env, 'DB_PORT'),
      database: env.DB_NAME,
      schema: env.DB_SCHEMA,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
    },
    queue: {
      region: env.AWS_REGION,
      endpoint: env.SQS_ENDPOINT || undefined,
      url: env.QUEUE_NOTIFICATIONS_URL,
    },
    mail: {
      host: env.SMTP_HOST,
      port: readPort(env, 'SMTP_PORT'),
      from: env.MAIL_FROM,
      user: env.SMTP_USER || undefined,
      password: env.SMTP_PASSWORD || undefined,
    },
    bot: { url: env.BOT_URL, apiKey: env.API_KEY_BOT },
    directory: {
      url: env.LDAP_GRAPHQL_URL,
      username: env.LDAP_ADMIN_USER,
      password: env.LDAP_ADMIN_PASSWORD,
    },
  };
}
