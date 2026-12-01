const LOCALE = 'es-CO';

const amount = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const calendarDate = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long', timeZone: 'UTC' });
const monthAndYear = new Intl.DateTimeFormat(LOCALE, {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const localInstant = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

const CATEGORIES = new Map(Object.entries({
  PLUMBING: 'Plomería',
  ELECTRICAL: 'Electricidad',
  APPLIANCE: 'Electrodomésticos',
  STRUCTURE: 'Estructura',
  OTHER: 'Otra',
}));

const REQUEST_STATUSES = new Map(Object.entries({
  OPEN: 'Abierta',
  ASSIGNED: 'Asignada',
  IN_PROGRESS: 'En curso',
  CLOSED: 'Cerrada',
  CANCELLED: 'Cancelada',
}));

export const formatMoney = (value) => `$${amount.format(value)}`;
export const formatDate = (value) => calendarDate.format(new Date(`${value}T00:00:00Z`));
export const formatPeriod = (value) => monthAndYear.format(new Date(`${value}-01T00:00:00Z`));
export const formatInstant = (value) => localInstant.format(new Date(value));
export const categoryName = (value) => CATEGORIES.get(value) ?? value;
export const requestStatusName = (value) => REQUEST_STATUSES.get(value) ?? value;
