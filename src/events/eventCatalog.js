const TENANT = { role: 'tenant', field: 'tenantUserId' };
const OWNER = { role: 'owner', field: 'ownerUserId' };
const TECHNICIAN = { role: 'technician', field: 'technicianUserId' };

const INVOICE_FIELDS = { period: 'period', totalAmount: 'money', dueDate: 'date' };
const MAINTENANCE_FIELDS = { category: 'text', status: 'text' };

function define(recipients, fields) {
  const recipientFields = Object.fromEntries(recipients.map(({ field }) => [field, 'userId']));
  return Object.freeze({ recipients, fields: { ...recipientFields, ...fields } });
}

export const eventCatalog = new Map(Object.entries({
  'lease.created': define([TENANT, OWNER], {
    rentAmount: 'money',
    startDate: 'date',
    endDate: 'date',
  }),
  'invoice.issued': define([TENANT], INVOICE_FIELDS),
  'invoice.overdue': define([TENANT], INVOICE_FIELDS),
  'payment.registered': define([TENANT, OWNER], { amount: 'money', paidAt: 'instant' }),
  'receipt.ready': define([TENANT], { receiptNumber: 'text' }),
  'maintenance.created': define([OWNER], MAINTENANCE_FIELDS),
  'maintenance.assigned': define([TECHNICIAN, TENANT], MAINTENANCE_FIELDS),
  'maintenance.closed': define([TENANT, OWNER], MAINTENANCE_FIELDS),
  'rent.reminder-due': define([TENANT], {
    period: 'period',
    pendingAmount: 'money',
    dueDate: 'date',
    daysUntilDue: 'integer',
  }),
}));

export function recipientsOf(event) {
  const byUser = new Map();
  for (const { role, field } of eventCatalog.get(event.eventType).recipients) {
    const userId = event.data[field];
    if (!byUser.has(userId)) {
      byUser.set(userId, { role, userId });
    }
  }
  return [...byUser.values()];
}
