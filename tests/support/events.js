const people = {
  tenantUserId: 'inquilino.demo',
  ownerUserId: 'propietario.demo',
  technicianUserId: 'tecnico.demo',
};

const invoice = { ...people, period: '2026-12', totalAmount: 1200000, dueDate: '2026-12-05' };
const maintenance = { ...people, category: 'PLUMBING', status: 'ASSIGNED' };

export const sampleData = {
  'lease.created': {
    ...people,
    rentAmount: 950000,
    startDate: '2026-12-01',
    endDate: '2027-11-30',
  },
  'invoice.issued': invoice,
  'invoice.overdue': invoice,
  'payment.registered': { ...people, amount: 500000, paidAt: '2026-12-02T03:30:00Z' },
  'receipt.ready': { ...people, receiptNumber: 'TECHO-2026-000001' },
  'maintenance.created': maintenance,
  'maintenance.assigned': maintenance,
  'maintenance.closed': maintenance,
  'rent.reminder-due': {
    ...people,
    period: '2026-12',
    pendingAmount: 700000,
    dueDate: '2026-12-05',
    daysUntilDue: 3,
  },
};

export function envelopeOf(eventType, overrides = {}) {
  return {
    eventId: '6f1c2a9e-3b7d-4c51-8a42-9d0e5f7b1c23',
    eventType,
    version: 1,
    occurredAt: '2026-12-01T10:00:00-05:00',
    requestId: 'peticion-de-prueba',
    traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
    source: 'payments',
    data: sampleData[eventType],
    ...overrides,
  };
}
