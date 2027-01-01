// Business rules shared by the public site and the owner's panel. When the
// backend arrives these same rules move to the server, which has the final say.
import { prices, serviceAreas, towns, settings, holidays, daysOff, blockedPeriods, OUT_OF_AREA_MESSAGE } from './fixtures.js';
import { today, nowMinutes, addDays, weekday } from './dates.js';

const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const money = (n) => euro.format(n);

export function quote(town, duration) {
  const base = prices[duration];
  return { base, surcharge: town.surcharge, total: base + town.surcharge };
}

export const normalise = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’´`]/g, "'").toLowerCase().trim().replace(/\s+/g, ' ');

const listFormat = new Intl.ListFormat('es', { type: 'disjunction' });

/** -> { status: 'incomplete' | 'out' | 'mismatch' | 'ok', message, town } */
export function checkArea(postalCode, townText) {
  const code = postalCode.trim();
  if (!/^\d{5}$/.test(code)) {
    return { status: 'incomplete', field: 'postal', message: 'Escribe un código postal de 5 cifras.' };
  }
  const area = serviceAreas.find((a) => a.postalCode === code);
  if (!area) return { status: 'out', message: OUT_OF_AREA_MESSAGE };

  const names = listFormat.format(area.towns.map((t) => t.name));
  const typed = normalise(townText);
  if (!typed) {
    return { status: 'incomplete', field: 'town', message: `El ${code} corresponde a ${names}. Escribe tu localidad.` };
  }
  const town = towns.find(
    (t) => t.postalCode === code && (normalise(t.name) === typed || (t.aliases || []).some((alias) => normalise(alias) === typed)),
  );
  if (!town) {
    return { status: 'mismatch', message: `El código postal ${code} corresponde a ${names}. Revisa que el código y la localidad coincidan.` };
  }
  return { status: 'ok', town, message: '' };
}

/** Reason the whole day is closed, or '' when it is a working day. */
export function closedReason(date) {
  return holidays[date.slice(5)] || daysOff[date] || (settings.schedule[weekday(date)] ? '' : 'Cerrado');
}

export const workingIntervals = (date) => (closedReason(date) ? [] : settings.schedule[weekday(date)]);
export const blocksOn = (date) => blockedPeriods.filter((b) => b.date === date);
export const holdsSlot = (a) => a.status === 'pending' || a.status === 'confirmed';

export function isPast(date, end) {
  const now = today();
  return date < now || (date === now && end <= nowMinutes());
}

/** Start times (minutes) that can really be booked for that date and duration. */
export function freeSlots(date, duration, appointments) {
  const now = today();
  if (date < now || date > addDays(now, settings.horizonDays)) return [];
  const earliest = date === now ? nowMinutes() + settings.minNotice : 0;
  const booked = appointments.filter((a) => a.date === date && holdsSlot(a));
  const blocked = blocksOn(date);
  const result = [];
  for (const [open, close] of workingIntervals(date)) {
    for (let start = open; start + duration <= close; start += settings.slotStep) {
      const end = start + duration;
      const clash =
        booked.some((a) => start < a.start + a.duration + settings.buffer && end > a.start - settings.buffer) ||
        blocked.some((b) => start < b.end && end > b.start);
      if (!clash && start >= earliest) result.push(start);
    }
  }
  return result;
}
