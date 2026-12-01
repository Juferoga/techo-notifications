import {
  categoryName,
  formatDate,
  formatInstant,
  formatMoney,
  formatPeriod,
  requestStatusName,
} from './formats.js';

const CHECK_PORTAL = 'Consulta el detalle en el portal de Techo.';

function maintenanceDetails({ category, status }) {
  return [
    ['Categoría', categoryName(category)],
    ['Estado', requestStatusName(status)],
  ];
}

function dueIn(days) {
  if (days < 0) {
    return 'ya venció';
  }
  if (days === 0) {
    return 'vence hoy';
  }
  return days === 1 ? 'vence en 1 día' : `vence en ${days} días`;
}

const notificationContents = new Map(Object.entries({
  'lease.created': (data, role) => ({
    ...(role === 'owner'
      ? {
        subject: 'Se activó un contrato en una de tus unidades',
        intro: 'Una de tus unidades ya tiene un contrato de arriendo activo.',
      }
      : {
        subject: 'Tu contrato de arriendo quedó activo',
        intro: 'Tu contrato de arriendo ya está activo.',
      }),
    details: [
      ['Canon mensual', formatMoney(data.rentAmount)],
      ['Inicio', formatDate(data.startDate)],
      ['Fin', formatDate(data.endDate)],
    ],
  }),
  'invoice.issued': (data) => ({
    subject: 'Tienes una nueva cuenta de cobro',
    intro: 'Generamos tu cuenta de cobro del arriendo.',
    details: [
      ['Periodo', formatPeriod(data.period)],
      ['Total', formatMoney(data.totalAmount)],
      ['Fecha límite de pago', formatDate(data.dueDate)],
    ],
  }),
  'invoice.overdue': (data) => ({
    subject: 'Tu cuenta de cobro está en mora',
    intro: 'Tu cuenta de cobro venció y quedó en mora. Revisa tu saldo pendiente antes de pagar.',
    details: [
      ['Periodo', formatPeriod(data.period)],
      ['Total de la cuenta', formatMoney(data.totalAmount)],
      ['Fecha de vencimiento', formatDate(data.dueDate)],
    ],
  }),
  'payment.registered': (data, role) => ({
    ...(role === 'owner'
      ? {
        subject: 'Registramos un pago de tu arrendatario',
        intro: 'Quedó registrado un pago de uno de tus contratos.',
      }
      : { subject: 'Registramos tu pago', intro: 'Tu pago quedó registrado.' }),
    details: [
      ['Valor', formatMoney(data.amount)],
      ['Fecha del pago', formatInstant(data.paidAt)],
    ],
  }),
  'receipt.ready': (data) => ({
    subject: 'Tu recibo está listo',
    intro: 'Ya puedes descargar el recibo de tu pago desde el portal de Techo.',
    details: [['Número de recibo', data.receiptNumber]],
  }),
  'maintenance.created': (data) => ({
    subject: 'Nueva solicitud de mantenimiento',
    intro: 'Registraron una solicitud de mantenimiento en una de tus unidades.',
    details: maintenanceDetails(data),
  }),
  'maintenance.assigned': (data, role) => ({
    ...(role === 'technician'
      ? {
        subject: 'Te asignaron una solicitud de mantenimiento',
        intro: 'Tienes una nueva solicitud de mantenimiento a tu cargo.',
      }
      : {
        subject: 'Tu solicitud de mantenimiento ya tiene técnico',
        intro: 'Asignamos un técnico a tu solicitud de mantenimiento.',
      }),
    details: maintenanceDetails(data),
  }),
  'maintenance.closed': (data, role) => ({
    ...(role === 'owner'
      ? {
        subject: 'Se cerró una solicitud de mantenimiento de tu unidad',
        intro: 'Cerraron una solicitud de mantenimiento en una de tus unidades.',
      }
      : {
        subject: 'Tu solicitud de mantenimiento quedó cerrada',
        intro: 'Cerraron tu solicitud de mantenimiento.',
      }),
    details: maintenanceDetails(data),
  }),
  'rent.reminder-due': (data) => ({
    subject: 'Recordatorio de pago de tu arriendo',
    intro: `Tu cuenta de cobro ${dueIn(data.daysUntilDue)}.`,
    details: [
      ['Periodo', formatPeriod(data.period)],
      ['Saldo pendiente', formatMoney(data.pendingAmount)],
      ['Fecha límite de pago', formatDate(data.dueDate)],
    ],
  }),
}));

export function contentFor(eventType, data, role) {
  return { closing: CHECK_PORTAL, ...notificationContents.get(eventType)(data, role) };
}
