import nodemailer from 'nodemailer';
import { DependencyError } from '../resilience/dependencyError.js';

const NETWORK_CODES = new Set(['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS']);
const IMPLICIT_TLS_PORT = 465;

export function createSmtpTransport({ host, port, user, password }) {
  const secure = port === IMPLICIT_TLS_PORT;
  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: Boolean(user) && !secure,
    auth: user ? { user, pass: password } : undefined,
    dnsTimeout: 3000,
    connectionTimeout: 3000,
    greetingTimeout: 3000,
    socketTimeout: 5000,
  });
}

function toDependencyError(cause) {
  const { responseCode, code } = cause;
  const transient = responseCode ? responseCode < 500 : NETWORK_CODES.has(code);
  return new DependencyError(`SMTP no aceptó el correo (${responseCode || code || 'sin código'})`, {
    transient,
    cause,
  });
}

export function createEmailChannel({ transport, from, policy }) {
  const domain = from.slice(from.lastIndexOf('@') + 1);
  return {
    name: 'email',
    canReach: (user) => Boolean(user.email),
    async deliver({ user, notification, deliveryId }) {
      await policy.execute(async () => {
        try {
          await transport.sendMail({
            from: { name: 'Techo', address: from },
            to: { name: user.name, address: user.email },
            subject: notification.subject,
            text: notification.text,
            html: notification.html,
            messageId: `<${deliveryId}@${domain}>`,
            disableFileAccess: true,
            disableUrlAccess: true,
          });
        } catch (error) {
          throw toDependencyError(error);
        }
      });
      return 'sent';
    },
  };
}
