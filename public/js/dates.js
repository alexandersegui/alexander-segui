// Calendar helpers. Dates are 'YYYY-MM-DD' strings and times are minutes since
// midnight, both always meaning wall-clock time in Europe/Madrid.
const TZ = 'Europe/Madrid';

function madridParts() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

export function today() {
  const p = madridParts();
  return `${p.year}-${p.month}-${p.day}`;
}

export function nowMinutes() {
  const p = madridParts();
  return Number(p.hour) * 60 + Number(p.minute);
}

const asUtc = (date) => new Date(`${date}T00:00:00Z`);

export function addDays(date, n) {
  const d = asUtc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 1 = Monday … 7 = Sunday */
export const weekday = (date) => asUtc(date).getUTCDay() || 7;
export const startOfWeek = (date) => addDays(date, 1 - weekday(date));
export const startOfMonth = (date) => `${date.slice(0, 7)}-01`;

export function addMonths(date, n) {
  const d = asUtc(startOfMonth(date));
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

export const daysInMonth = (date) => Number(addDays(addMonths(date, 1), -1).slice(8));

export function hhmm(minutes) {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  return `${h}:${String(minutes % 60).padStart(2, '0')}`;
}

function formatter(options) {
  const f = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...options });
  return (date) => f.format(asUtc(date));
}

export const longDate = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = formatter({ weekday: 'short', day: 'numeric', month: 'short' });
export const monthName = formatter({ month: 'long', year: 'numeric' });
export const weekdayShort = formatter({ weekday: 'short' });
export const dayNumber = (date) => String(Number(date.slice(8)));
export const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);
