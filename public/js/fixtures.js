// ---------------------------------------------------------------------------
// SAMPLE DATA. Everything the screens show comes from this one module.
// PLAN.md replaces it, piece by piece, with Netlify Database and Functions.
// Service areas and prices are the owner's real ones. The schedule, clients
// and appointments are fictional.
// ---------------------------------------------------------------------------
import { today, nowMinutes, addDays, startOfWeek, weekday } from './dates.js';

export const OUT_OF_AREA_MESSAGE =
  'Lo sentimos, actualmente Alexander Segui Fisioterapia solo ofrece servicios a domicilio en determinadas zonas. Tu localidad se encuentra fuera de nuestra área de cobertura.';

export const prices = { 30: 30, 60: 50 };

// lon/lat place each town on the home page map; label is [dx, dy, anchor].
export const serviceAreas = [
  { postalCode: '03759', surcharge: 0, towns: [
    { id: 'benidoleig', name: 'Benidoleig', lon: -0.03, lat: 38.793, label: [13, 5, 'start'] },
  ] },
  { postalCode: '03790', surcharge: 0, towns: [
    { id: 'orba', name: 'Orba', lon: -0.063, lat: 38.78, label: [-13, 5, 'end'], major: true },
  ] },
  { postalCode: '03728', surcharge: 0, towns: [
    { id: 'alcalali', name: 'Alcalalí', lon: -0.04, lat: 38.75, label: [-13, 5, 'end'], major: true },
  ] },
  { postalCode: '03729', surcharge: 0, towns: [
    { id: 'lliber', name: 'Llíber', lon: 0.007, lat: 38.745, label: [13, 5, 'start'], major: true },
  ] },
  { postalCode: '03769', surcharge: 0, towns: [
    { id: 'sanet', name: 'Sanet y Negrals', aliases: ['sanet i negrals', 'sanet i els negrals', 'sanet', 'negrals', 'els negrals'], lon: -0.026, lat: 38.818, label: [6, 22, 'start'] },
    { id: 'benimeli', name: 'Benimeli', lon: -0.04, lat: 38.822, label: [0, -15, 'middle'] },
    { id: 'rafol', name: 'El Ràfol', aliases: ['rafol', "el rafol d'almunia", 'rafol de almunia', "rafol d'almunia", 'el rafol de almunia'], lon: -0.053, lat: 38.824, label: [-12, 4, 'end'] },
  ] },
  { postalCode: '03778', surcharge: 0, towns: [
    { id: 'beniarbeig', name: 'Beniarbeig', lon: -0.003, lat: 38.823, label: [0, -15, 'middle'] },
  ] },
  { postalCode: '03760', surcharge: 0, towns: [
    { id: 'ondara', name: 'Ondara', lon: 0.018, lat: 38.829, label: [13, 5, 'start'], major: true },
  ] },
  { postalCode: '03795', surcharge: 0, towns: [
    { id: 'sagra', name: 'Sagra', lon: -0.067, lat: 38.812, label: [-13, 4, 'end'] },
    { id: 'tormos', name: 'Tormos', lon: -0.072, lat: 38.803, label: [-13, 8, 'end'] },
  ] },
  { postalCode: '03750', surcharge: 0, towns: [
    { id: 'pedreguer', name: 'Pedreguer', lon: 0.035, lat: 38.794, label: [13, 5, 'start'], major: true },
  ] },
  { postalCode: '03700', surcharge: 10, towns: [
    { id: 'denia', name: 'Dénia', lon: 0.106, lat: 38.84, label: [0, 28, 'middle'], major: true },
  ] },
  { postalCode: '03780', surcharge: 10, towns: [
    { id: 'pego', name: 'Pego', lon: -0.117, lat: 38.843, label: [0, 28, 'middle'], major: true },
  ] },
];

export const towns = serviceAreas
  .flatMap((area) =>
    area.towns.map((t) => ({ ...t, postalCode: area.postalCode, surcharge: area.surcharge })),
  )
  .sort((a, b) => a.name.localeCompare(b.name, 'es'));

export const settings = {
  // Weekday (1 = Monday) -> working intervals, in minutes. Sample hours.
  schedule: {
    1: [[540, 840], [960, 1200]],
    2: [[540, 840], [960, 1200]],
    3: [[540, 840], [960, 1200]],
    4: [[540, 840], [960, 1200]],
    5: [[540, 840]],
  },
  slotStep: 30,
  buffer: 15,
  minNotice: 120,
  horizonDays: 60,
};

// Fixed-date holidays (MM-DD).
export const holidays = {
  '01-01': 'Año Nuevo',
  '01-06': 'Reyes',
  '05-01': 'Día del Trabajo',
  '08-15': 'Asunción',
  '10-09': 'Comunitat Valenciana',
  '10-12': 'Fiesta Nacional',
  '11-01': 'Todos los Santos',
  '12-06': 'Constitución',
  '12-08': 'Inmaculada',
  '12-25': 'Navidad',
};

const firstMonday = startOfWeek(today());

export const daysOff = { [addDays(firstMonday, 18)]: 'Día libre' };
export const blockedPeriods = [
  { date: addDays(firstMonday, 8), start: 720, end: 840, reason: 'Bloqueado' },
];

const clients = [
  ['Marina', 'Ferrer Pastor', 'ondara', 'Carrer Major, 14'],
  ['Joan', 'Mengual Ivars', 'denia', 'Carrer Diana, 32, 2.º B'],
  ['Carmen', 'Ribes Sala', 'pedreguer', 'Avinguda del Raval, 7'],
  ['Peter', 'Hollis', 'orba', 'Camí de la Font, 21'],
  ['Vicenta', 'Moll Server', 'pego', 'Carrer Sant Rafael, 5, 1.º'],
  ['Andreu', 'Costa Peretó', 'beniarbeig', 'Carrer Nou, 18'],
  ['Lucía', 'Navarro Gil', 'benidoleig', 'Plaça Major, 3'],
  ['Ingrid', 'Vogel', 'lliber', 'Partida Marnes, 40'],
  ['Rafael', 'Oliver Puig', 'sagra', 'Carrer de Dalt, 9'],
].map(([firstName, surname, townId, address], i) => {
  const town = towns.find((t) => t.id === townId);
  return { id: `C-${String(i + 1).padStart(3, '0')}`, firstName, surname, town, address, phone: `+34 600 000 00${i + 1}` };
});

// Weekday -> [start, duration, client index, asks for confirmation?]
const pattern = {
  1: [[540, 60, 0], [630, 30, 1, true], [720, 60, 2], [960, 60, 3], [1050, 30, 4, true]],
  2: [[570, 60, 5, true], [660, 30, 6], [990, 60, 7]],
  3: [[540, 30, 8], [600, 60, 1], [960, 30, 2], [1020, 60, 0, true]],
  4: [[540, 60, 4], [630, 60, 6], [780, 30, 3], [960, 60, 5], [1080, 30, 7, true]],
  5: [[540, 60, 2], [660, 30, 8, true], [750, 60, 7]],
};

function buildAppointments() {
  const list = [];
  const now = today();
  const minutes = nowMinutes();
  let pendingLeft = 4;
  let number = 1040;

  const add = (date, start, duration, clientIndex, status) => {
    const client = clients[clientIndex];
    const base = prices[duration];
    const surcharge = client.town.surcharge;
    number += 1;
    list.push({ id: `R-${number}`, client, date, start, duration, base, surcharge, total: base + surcharge, status });
  };

  for (let week = -1; week <= 3; week += 1) {
    for (let wd = 1; wd <= 5; wd += 1) {
      const date = addDays(firstMonday, week * 7 + wd - 1);
      if (holidays[date.slice(5)] || daysOff[date]) continue;
      pattern[wd].forEach(([start, duration, clientIndex, asks], i) => {
        if (week > 0 && (week + 2 + wd + i) % 4 === 3) return;
        const future = date > now || (date === now && start > minutes);
        const pending = Boolean(asks) && future && pendingLeft > 0;
        if (pending) pendingLeft -= 1;
        add(date, start, duration, clientIndex, pending ? 'pending' : 'confirmed');
      });
    }
  }

  // Released requests: they appear in the lists but hold no slot.
  let next = addDays(now, 1);
  while (weekday(next) > 5 || holidays[next.slice(5)] || daysOff[next]) next = addDays(next, 1);
  add(next, 1110, 60, 6, 'rejected');
  add(next, 660, 30, 3, 'cancelled');

  return list;
}

export const appointments = buildAppointments();
