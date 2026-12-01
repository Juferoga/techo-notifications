import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { eventCatalog } from '../../src/events/eventCatalog.js';
import { ACADEMIC_NOTICE } from '../../src/templates/messageBuilders.js';
import { renderNotification } from '../../src/templates/renderNotification.js';
import { sampleData } from '../support/events.js';

const render = (eventType, role = 'tenant', change = {}, recipientName = 'Ines Imaginaria') => (
  renderNotification({
    event: { eventType, data: { ...sampleData[eventType], ...change } },
    role,
    recipientName,
  })
);

describe('plantillas', () => {
  test('todo evento tiene texto para cada papel y termina con el aviso académico', () => {
    for (const [eventType, { recipients }] of eventCatalog) {
      for (const { role } of recipients) {
        const { subject, text, html } = render(eventType, role);

        assert.ok(subject.length > 0);
        assert.ok(text.startsWith(`${subject}\n\nHola, Ines Imaginaria.`), eventType);
        assert.ok(text.endsWith(ACADEMIC_NOTICE), eventType);
        assert.ok(html.includes(`<p><small>${ACADEMIC_NOTICE}</small></p>\n</body></html>`));
        assert.doesNotMatch(text, /undefined|NaN|null|\[object/);
      }
    }
  });

  test('el texto cambia según el papel de quien lo recibe', () => {
    assert.notEqual(
      render('maintenance.assigned', 'technician').subject,
      render('maintenance.assigned', 'tenant').subject,
    );
    assert.notEqual(
      render('payment.registered', 'owner').subject,
      render('payment.registered', 'tenant').subject,
    );
  });

  test('muestra pesos, fechas y periodos en español y en hora de Bogotá', () => {
    assert.match(render('invoice.issued').text, /Periodo: diciembre de 2026/);
    assert.match(render('invoice.issued').text, /Total: \$1\.200\.000/);
    assert.match(render('invoice.issued').text, /Fecha límite de pago: 5 de diciembre de 2026/);
    assert.match(render('payment.registered').text, /Fecha del pago: 1 de diciembre de 2026.+10:30/);
    assert.match(render('maintenance.closed').text, /Categoría: Plomería\nEstado: Asignada/);
  });

  test('el recordatorio dice cuánto falta', () => {
    const phrase = (daysUntilDue) => render('rent.reminder-due', 'tenant', { daysUntilDue }).text;

    assert.match(phrase(3), /vence en 3 días\./);
    assert.match(phrase(1), /vence en 1 día\./);
    assert.match(phrase(0), /vence hoy\./);
    assert.match(phrase(-1), /ya venció\./);
  });

  test('escapa en el HTML los datos que llegan de fuera', () => {
    const { html } = render(
      'receipt.ready',
      'tenant',
      { receiptNumber: '"><img src=x onerror=alert(1)>' },
      '<script>alert(\'x\')</script> & Cía',
    );

    assert.doesNotMatch(html, /<script|<img/);
    assert.match(html, /&lt;script&gt;alert\(&#39;x&#39;\)&lt;\/script&gt; &amp; Cía/);
    assert.match(html, /&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
  });

  test('un dato no puede crear líneas nuevas ni invertir el texto', () => {
    const { text } = render('maintenance.created', 'owner', {
      category: 'OTHER\r\n\r\nPaga en otro sitio ya‮',
    });

    assert.match(text, /Categoría: OTHER Paga en otro sitio ya\nEstado/);
  });
});
