import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createEmailChannel, createSmtpTransport } from '../../src/channels/emailChannel.js';
import { quickPolicy, recordingTransport } from '../support/doubles.js';

const delivery = {
  user: { userId: 'inquilino.demo', name: 'Ines', email: 'inquilino.demo@techo.test' },
  notification: { subject: 'Asunto', text: 'Texto', html: '<p>Texto</p>' },
  deliveryId: 'aviso-1',
};

function channelWith(...failures) {
  const transport = recordingTransport();
  transport.failures.push(...failures);
  const channel = createEmailChannel({
    transport,
    from: 'avisos@techo.test',
    policy: quickPolicy(),
  });
  return { channel, transport };
}

const smtpError = (fields) => Object.assign(new Error('550 <alguien@techo.test> rechazado'), fields);

describe('canal de correo', () => {
  test('envía texto y HTML sin permitir adjuntos desde archivos o URL', async () => {
    const { channel, transport } = channelWith();

    assert.equal(await channel.deliver(delivery), 'sent');

    assert.deepEqual(transport.sent[0], {
      from: { name: 'Techo', address: 'avisos@techo.test' },
      to: { name: 'Ines', address: 'inquilino.demo@techo.test' },
      subject: 'Asunto',
      text: 'Texto',
      html: '<p>Texto</p>',
      messageId: '<aviso-1@techo.test>',
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  });

  for (const failure of [{ responseCode: 451 }, { code: 'ECONNECTION' }]) {
    test(`reintenta un fallo transitorio ${JSON.stringify(failure)}`, async () => {
      const { channel, transport } = channelWith(smtpError(failure), smtpError(failure));

      await channel.deliver(delivery);

      assert.equal(transport.sent.length, 1);
    });
  }

  test('no reintenta un rechazo definitivo ni repite la dirección en el error', async () => {
    const { channel, transport } = channelWith(smtpError({ responseCode: 550 }));

    await assert.rejects(channel.deliver(delivery), { message: 'SMTP no aceptó el correo (550)' });

    assert.equal(transport.sent.length, 0);
    assert.equal(transport.failures.length, 0);
  });

  test('con credenciales exige cifrado y sin ellas no autentica', () => {
    const local = createSmtpTransport({ host: 'mailpit', port: 1025 });
    const cloud = createSmtpTransport({ host: 'smtp.test', port: 587, user: 'u', password: 'p' });
    const implicit = createSmtpTransport({ host: 'smtp.test', port: 465, user: 'u', password: 'p' });

    assert.equal(local.options.auth, undefined);
    assert.equal(local.options.requireTLS, false);
    assert.equal(cloud.options.requireTLS, true);
    assert.equal(implicit.options.secure, true);
  });
});
