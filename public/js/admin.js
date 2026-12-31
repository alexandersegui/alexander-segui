import { towns } from './fixtures.js';
import { supabase } from './supabase.js';

let appointments = [];
const settings = { horizonDays: 45 };

async function adminSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user?.email?.toLowerCase() === 'fisioterapia@alexandersegui.es') return true;
  document.body.innerHTML = '';
  const main = document.createElement('main');
  main.style.cssText = 'max-width:440px;margin:10vh auto;padding:32px;font:16px/1.5 system-ui;color:#123;background:#fff;border-radius:16px';
  const title = document.createElement('h1'); title.textContent = 'Acceso de administración';
  const intro = document.createElement('p'); intro.textContent = 'Inicia sesión con la cuenta autorizada de Alexander Segui Fisioterapia.';
  const form = document.createElement('form');
  const email = document.createElement('input'); email.type='email'; email.required=true; email.autocomplete='username'; email.value='fisioterapia@alexandersegui.es'; email.setAttribute('aria-label','Correo electrónico'); email.style.cssText='display:block;width:100%;box-sizing:border-box;padding:12px;margin:8px 0 16px';
  const password = document.createElement('input'); password.type='password'; password.required=true; password.autocomplete='current-password'; password.setAttribute('aria-label','Contraseña'); password.placeholder='Contraseña'; password.style.cssText='display:block;width:100%;box-sizing:border-box;padding:12px;margin:8px 0 16px';
  const submit=document.createElement('button'); submit.type='submit'; submit.textContent='Entrar'; submit.style.cssText='padding:12px 22px;background:#006b50;color:white;border:0;border-radius:8px;font-weight:600';
  const message=document.createElement('p'); message.setAttribute('role','alert');
  form.append(email,password,submit,message);
  form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;message.textContent='Comprobando acceso…';const {data,error}=await supabase.auth.signInWithPassword({email:email.value.trim(),password:password.value});if(error||data.user?.email?.toLowerCase()!=='fisioterapia@alexandersegui.es'){if(data.session)await supabase.auth.signOut();message.textContent='No se ha podido validar el acceso. Comprueba los datos.';submit.disabled=false;password.value='';return;}location.reload();});
  main.append(title,intro,form); document.body.append(main); return false;
}

if (!(await adminSession())) throw new Error('Admin authentication required');

async function loadAppointments() {
  const { data, error } = await supabase.from('appointments').select('*, customers(*)').order('starts_at');
  if (error) throw error;
  appointments = (data || []).map(row => {
    const customer = row.customers;
    const town = towns.find(t => t.postalCode === customer.postal_code);
    const start = new Date(row.starts_at);
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(start);
    const get = type => parts.find(p=>p.type===type)?.value;
    const date = `${get('year')}-${get('month')}-${get('day')}`;
    const minutes = Number(get('hour'))*60+Number(get('minute'));
    const matchedTown = town ? { ...town, surcharge: row.travel_fee_cents/100 } : { name: customer.locality, postalCode: customer.postal_code, surcharge: row.travel_fee_cents/100 };
    return { id:row.id, date, start:minutes, duration:row.duration_minutes, base:row.base_price_cents/100, surcharge:row.travel_fee_cents/100, total:row.total_price_cents/100, status:row.status, client:{id:customer.id,firstName:customer.first_name,surname:customer.surname,town:matchedTown,address:customer.address,phone:customer.phone} };
  });
}

try { await loadAppointments(); } catch (error) {
  document.body.innerHTML = '<main style="max-width:600px;margin:10vh auto;padding:24px;font:16px system-ui"><h1>No se han podido cargar las citas</h1><p>Comprueba la conexión y los permisos de Supabase. No se mostrarán datos ficticios.</p></main>';
  throw error;
}
import { quote, money, freeSlots, holdsSlot, isPast, closedReason, workingIntervals, blocksOn } from './booking-rules.js';
import { today, addDays, addMonths, startOfWeek, startOfMonth, daysInMonth, weekday, hhmm, longDate, shortDate, monthName, weekdayShort, dayNumber, capitalise } from './dates.js';
import { h, $, $$ } from './dom.js';
import { applyAssets } from './assets.js';

applyAssets();

const DAY_START = 8 * 60;
const DAY_END = 20 * 60;
const STATUS = { pending: 'Pendiente', confirmed: 'Confirmada', rejected: 'Rechazada', cancelled: 'Cancelada' };

function nextOpenDay() {
  let d = today();
  for (let i = 0; i < 14 && closedReason(d); i += 1) d = addDays(d, 1);
  return d;
}

const state = {
  filter: 'pending',
  mode: window.matchMedia('(max-width: 56rem)').matches ? 'day' : 'week',
  date: nextOpenDay(),
};

const endOf = (a) => a.start + a.duration;
const fullName = (a) => `${a.client.firstName} ${a.client.surname}`;
const timeRange = (a) => `${hhmm(a.start)} a ${hhmm(endOf(a))}`;
const byTime = (a, b) => a.date.localeCompare(b.date) || a.start - b.start;
const withStatus = (status) => appointments.filter((a) => a.status === status).sort(byTime);
const upcoming = (status) => withStatus(status).filter((a) => !isPast(a.date, endOf(a)));
const statusTag = (a) => h('span', { class: `status status-${a.status}` }, STATUS[a.status]);
const button = (label, onclick, kind = '') => h('button', { type: 'button', class: `button ${kind}`, onclick }, label);

// --- Views ------------------------------------------------------------------
function heading(text) {
  return h('h1', { tabindex: '-1' }, text);
}

function agendaRow(a) {
  return h('button', { type: 'button', class: 'agenda-row', onclick: () => openDetail(a) },
    h('span', null, timeRange(a)),
    h('strong', null, `${fullName(a)}, ${a.client.town.name}`),
    statusTag(a));
}

function viewSummary() {
  const next = upcoming('confirmed')[0];
  const pending = upcoming('pending');
  let free = 0;
  for (let i = 0; i < 7; i += 1) free += freeSlots(addDays(today(), i), 30, appointments).length;

  const figures = [
    ['Solicitudes pendientes', pending.length],
    ['Próximas confirmadas', upcoming('confirmed').length],
    ['Rechazadas', withStatus('rejected').length],
    ['Canceladas', withStatus('cancelled').length],
    ['Horas de inicio libres en 7 días', free],
    ['Clientes registrados', new Set(appointments.map((a) => a.client.id)).size],
  ];
  const agendaDay = next ? next.date : today();
  const agenda = appointments.filter((a) => a.date === agendaDay && holdsSlot(a)).sort(byTime);

  return [
    heading('Resumen'),
    h('dl', { class: 'figures' }, figures.map(([label, n]) => h('div', null, h('dt', null, label), h('dd', null, String(n))))),
    h('div', { class: 'overview' },
      h('section', null,
        h('h2', null, 'Pendientes de responder'),
        requestList(pending, 'No tienes solicitudes pendientes.')),
      h('section', null,
        h('div', { class: 'next' },
          h('h2', null, 'Próxima cita'),
          next
            ? [
                h('p', { class: 'next-when' }, `${capitalise(longDate(next.date))}, ${hhmm(next.start)}`),
                h('p', { class: 'next-where' }, fullName(next), h('br'), `${next.client.address}, ${next.client.town.name}`, h('br'), `${next.duration} minutos, ${money(next.total)}`),
                button('Ver detalle', () => openDetail(next), 'button-light'),
              ]
            : h('p', { class: 'next-where' }, 'No hay citas confirmadas próximamente.')),
        h('div', { class: 'agenda' },
          h('h2', null, `Agenda del ${longDate(agendaDay)}`),
          agenda.length ? agenda.map(agendaRow) : h('p', { class: 'empty' }, 'Sin citas este día.')))),
  ];
}

function requestRow(a) {
  const { client } = a;
  return h('article', { class: 'request' },
    h('div', { class: 'request-when' },
      h('strong', null, capitalise(shortDate(a.date))),
      h('span', null, `${timeRange(a)} (${a.duration} min)`)),
    h('div', { class: 'request-who' },
      h('strong', null, fullName(a)), ' ', a.status !== 'pending' && statusTag(a),
      h('p', null, `${client.address}, ${client.town.postalCode} ${client.town.name}`),
      h('p', null, client.phone)),
    h('div', { class: 'request-price' },
      h('strong', null, money(a.total)),
      a.surcharge ? `${money(a.base)} + ${money(a.surcharge)} despl.` : 'Sin desplazamiento'),
    h('div', { class: 'request-actions' },
      a.status === 'pending' && [
        button('Confirmar cita', () => setStatus(a, 'confirmed')),
        button('Modificar cita', () => openEdit(a), 'button-quiet'),
        button('Rechazar cita', () => openRelease(a), 'button-quiet'),
      ],
      a.status === 'confirmed' && [
        button('Modificar cita', () => openEdit(a), 'button-quiet'),
        button('Cancelar cita', () => openRelease(a), 'button-quiet'),
      ]));
}

function requestList(list, emptyText) {
  return list.length
    ? h('div', { class: 'requests' }, list.map(requestRow))
    : h('p', { class: 'empty' }, emptyText);
}

function tabs(options, current, onPick, label) {
  return h('div', { class: 'tabs', role: 'group', 'aria-label': label },
    options.map(([id, text]) =>
      h('button', { type: 'button', 'data-tab': id, 'aria-pressed': String(id === current), onclick: () => { onPick(id); render(); $(`[data-tab="${id}"]`).focus(); } }, text)));
}

function viewRequests() {
  const filters = [['pending', 'Pendientes'], ['rejected', 'Rechazadas'], ['cancelled', 'Canceladas']];
  const empty = {
    pending: 'No tienes solicitudes pendientes.',
    rejected: 'No has rechazado ninguna solicitud.',
    cancelled: 'No hay citas canceladas.',
  };
  const list = state.filter === 'pending' ? upcoming('pending') : withStatus(state.filter);
  return [
    h('div', { class: 'list-head' }, heading('Solicitudes de cita'), tabs(filters, state.filter, (id) => { state.filter = id; }, 'Filtrar solicitudes')),
    requestList(list, empty[state.filter]),
  ];
}

function viewConfirmed() {
  return [heading('Citas confirmadas'), requestList(upcoming('confirmed'), 'No hay citas confirmadas próximamente.')];
}

// --- Calendar ---------------------------------------------------------------
const place = (start, end) => ({
  top: `calc(var(--hour) * ${(start - DAY_START) / 60})`,
  height: `calc(var(--hour) * ${(end - start) / 60})`,
});

function dayColumn(date) {
  return h('div', { class: 'column' },
    workingIntervals(date).map(([open, close]) => h('div', { class: 'open', style: place(open, close) })),
    blocksOn(date).map((b) => h('div', { class: 'blocked', style: place(b.start, b.end) }, b.reason)),
    appointments.filter((a) => a.date === date && holdsSlot(a)).sort(byTime).map((a) =>
      h('button', {
        type: 'button',
        class: `event event-${a.status}${isPast(a.date, endOf(a)) ? ' is-past' : ''}`,
        style: place(a.start, endOf(a)),
        'aria-label': `${timeRange(a)}, ${fullName(a)}, ${a.client.town.name}, ${STATUS[a.status]}`,
        onclick: () => openDetail(a),
      },
        h('span', null, h('strong', null, hhmm(a.start)), ` ${a.client.firstName} ${a.client.surname.split(' ')[0]}`),
        a.duration > 30 && h('span', null, a.client.town.name))));
}

function timeGrid(days) {
  const hours = [];
  for (let m = DAY_START; m < DAY_END; m += 60) hours.push(h('span', { style: { top: place(m, m).top } }, hhmm(m)));
  const grid = h('div', { class: `week${days.length > 1 ? ' is-week' : ''}` },
    h('div', { class: 'week-corner' }),
    days.map((d) => h('div', { class: `week-day${d === today() ? ' is-today' : ''}` },
      capitalise(weekdayShort(d)), h('strong', null, dayNumber(d)), h('small', null, closedReason(d) || 'Abierto'))),
    h('div', { class: 'hours' }, hours),
    days.map(dayColumn));
  grid.style.setProperty('--days', String(days.length));
  return grid;
}

function monthGrid() {
  const first = startOfMonth(state.date);
  const cells = [];
  for (let i = 0; i < daysInMonth(first); i += 1) {
    const date = addDays(first, i);
    const list = appointments.filter((a) => a.date === date);
    const confirmed = list.filter((a) => a.status === 'confirmed').length;
    const pending = list.filter((a) => a.status === 'pending').length;
    const closed = closedReason(date);
    cells.push(
      h('button', {
        type: 'button',
        class: `month-cell${closed ? ' is-closed' : ''}${date === today() ? ' is-today' : ''}`,
        style: i === 0 ? { gridColumnStart: String(weekday(date)) } : {},
        onclick: () => { state.date = date; state.mode = 'day'; render(true); },
      },
        h('b', null, dayNumber(date)),
        closed && h('small', null, closed),
        confirmed > 0 && h('span', { class: 'status status-confirmed' }, `${confirmed} ${confirmed === 1 ? 'cita' : 'citas'}`),
        pending > 0 && h('span', { class: 'status status-pending' }, `${pending} pend.`),
        blocksOn(date).length > 0 && h('small', null, 'Franja bloqueada')),
    );
  }
  return h('div', { class: 'month' }, ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => h('span', null, d)), cells);
}

function move(direction) {
  if (state.mode === 'month') state.date = addMonths(state.date, direction);
  else state.date = addDays(state.date, direction * (state.mode === 'week' ? 7 : 1));
  render();
  $(`[data-move="${direction}"]`).focus();
}

function viewCalendar() {
  const monday = startOfWeek(state.date);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const title = {
    day: () => capitalise(longDate(state.date)),
    week: () => `Del ${shortDate(week[0])} al ${shortDate(week[6])}`,
    month: () => capitalise(monthName(state.date)),
  }[state.mode]();
  const legend = [['', 'Disponible'], ['key-pending', 'Pendiente'], ['key-confirmed', 'Confirmada'], ['key-blocked', 'Bloqueado'], ['key-closed', 'No disponible']];

  return [
    heading('Calendario'),
    h('div', { class: 'cal-head' },
      h('h2', { 'aria-live': 'polite' }, title),
      h('div', { class: 'cal-nav' },
        h('button', { type: 'button', 'data-move': '-1', onclick: () => move(-1) }, 'Anterior'),
        h('button', { type: 'button', onclick: () => { state.date = today(); render(); } }, 'Hoy'),
        h('button', { type: 'button', 'data-move': '1', onclick: () => move(1) }, 'Siguiente')),
      tabs([['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']], state.mode, (id) => { state.mode = id; }, 'Vista del calendario')),
    h('ul', { class: 'legend' }, legend.map(([cls, text]) => h('li', null, h('span', { class: `key ${cls}` }), text))),
    h('div', { class: 'cal-scroll' }, state.mode === 'month' ? monthGrid() : timeGrid(state.mode === 'week' ? week : [state.date])),
  ];
}

// --- Dialog -----------------------------------------------------------------
const dialog = $('#detail');
// Close on a backdrop click, but not on the dialog's own padding.
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
  if (!inside) dialog.close();
});

function showDialog(title, tag, ...content) {
  dialog.replaceChildren(
    h('div', { class: 'detail-head' },
      h('div', null, h('h2', { id: 'detail-title' }, title), tag),
      button('Cerrar', () => dialog.close(), 'button-quiet')),
    ...content.flat().filter(Boolean),
  );
  if (!dialog.open) dialog.showModal();
}

function openDetail(a) {
  const { client } = a;
  const rows = [
    ['Fecha', capitalise(longDate(a.date))],
    ['Hora', `${timeRange(a)} (${a.duration} min)`],
    ['Teléfono', client.phone],
    ['Dirección', client.address],
    ['Localidad', `${client.town.postalCode} ${client.town.name}`],
    ['Precio base', money(a.base)],
    ['Desplazamiento', money(a.surcharge)],
    ['Precio total', money(a.total)],
    ['Referencia', a.id],
  ];
  const editable = holdsSlot(a) && !isPast(a.date, endOf(a));
  showDialog(fullName(a), statusTag(a),
    h('dl', { class: 'detail-list' }, rows.map(([label, text]) => h('div', null, h('dt', null, label), h('dd', null, text)))),
    editable && h('div', { class: 'detail-actions' },
      a.status === 'pending' && button('Confirmar cita', () => setStatus(a, 'confirmed')),
      button('Modificar cita', () => openEdit(a), 'button-quiet'),
      button(a.status === 'pending' ? 'Rechazar cita' : 'Cancelar cita', () => openRelease(a), 'button-quiet')));
}

/** Reject a pending request or cancel a confirmed one: both free the slot. */
function openRelease(a) {
  const pending = a.status === 'pending';
  showDialog(pending ? '¿Rechazar esta solicitud?' : '¿Cancelar esta cita?', null,
    h('p', { class: 'detail-text' }, `${fullName(a)}, ${longDate(a.date)} a las ${hhmm(a.start)}. El hueco quedará libre para otras reservas.`),
    h('div', { class: 'detail-actions' },
      button(pending ? 'Rechazar cita' : 'Cancelar cita', () => setStatus(a, pending ? 'rejected' : 'cancelled'), 'button-danger'),
      button('Volver al detalle', () => openDetail(a), 'button-quiet')));
}

function openEdit(a) {
  const others = appointments.filter((x) => x !== a);
  const date = h('input', { type: 'date', id: 'edit-date', value: a.date, min: today(), max: addDays(today(), settings.horizonDays) });
  const duration = h('select', { id: 'edit-duration' }, [30, 60].map((m) => h('option', { value: m, selected: m === a.duration }, `${m} minutos`)));
  const time = h('select', { id: 'edit-time' });
  const note = h('p', { class: 'edit-note', role: 'status' });
  const save = button('Guardar cambios', async () => {
    if (!date.value || !time.value) return;
    const startMinutes = Number(time.value);
    const minutes = Number(duration.value);
    const startAt = new Date(`${date.value}T${hhmm(startMinutes)}:00`);
    const endAt = new Date(startAt.getTime() + minutes * 60000);
    const pricing = quote(a.client.town, minutes);
    save.disabled = true;
    const { error } = await supabase.from('appointments').update({
      starts_at: startAt.toISOString(),
      ends_at: endAt.toISOString(),
      duration_minutes: minutes,
      base_price_cents: Math.round(pricing.base * 100),
      travel_fee_cents: Math.round(pricing.surcharge * 100),
      updated_at: new Date().toISOString(),
    }).eq('id', a.id);
    if (error) {
      save.disabled = false;
      note.textContent = 'No se ha podido guardar. Puede que ese horario ya esté ocupado.';
      return;
    }
    await loadAppointments();
    finish('Cita modificada.');
  });

  function refresh() {
    const minutes = Number(duration.value);
    const free = date.value ? freeSlots(date.value, minutes, others) : [];
    const wanted = Number(time.value) || a.start;
    time.replaceChildren(...free.map((t) => h('option', { value: t, selected: t === wanted }, hhmm(t))));
    time.disabled = !free.length;
    save.disabled = !free.length;
    note.textContent = free.length
      ? `Precio total: ${money(quote(a.client.town, minutes).total)}`
      : `Sin huecos ese día${date.value && closedReason(date.value) ? ` (${closedReason(date.value)})` : ''}. Elige otra fecha.`;
  }
  date.addEventListener('change', refresh);
  duration.addEventListener('change', refresh);
  refresh();

  const field = (label, input) => h('div', { class: 'field' }, h('label', { for: input.id }, label), input);
  showDialog('Modificar cita', h('p', null, fullName(a)),
    h('div', { class: 'edit-grid' }, field('Fecha', date), field('Hora', time), field('Duración', duration)),
    note,
    h('div', { class: 'detail-actions' }, save, button('Volver al detalle', () => openDetail(a), 'button-quiet')));
}

// --- Changes ----------------------------------------------------------------
let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 3500);
}

function finish(message) {
  if (dialog.open) dialog.close();
  render(true);
  toast(message);
}

async function setStatus(a, status) {
  const { error } = await supabase.from('appointments').update({ status, updated_at: new Date().toISOString() }).eq('id', a.id);
  if (error) { toast('No se ha podido guardar el cambio. Inténtalo de nuevo.'); return; }
  a.status = status;
  finish({
    confirmed: `Cita de ${a.client.firstName} confirmada.`,
    rejected: 'Solicitud rechazada. El hueco vuelve a estar libre.',
    cancelled: 'Cita cancelada. El hueco vuelve a estar libre.',
  }[status]);
}

// --- Routing ----------------------------------------------------------------
const views = { resumen: viewSummary, calendario: viewCalendar, solicitudes: viewRequests, confirmadas: viewConfirmed };

let current = 'resumen';

function render(focusHeading = false) {
  const requested = location.hash.slice(1);
  if (views[requested] || !requested) current = requested || 'resumen';
  const id = current;
  $('#vista').replaceChildren(...views[id]());
  $('#pending-badge').textContent = String(upcoming('pending').length || '');
  $$('#admin-nav a').forEach((link) => {
    if (link.hash === `#${id}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (focusHeading) $('#vista h1').focus({ preventScroll: true });
}

window.addEventListener('hashchange', () => {
  if (location.hash === '#vista') return;
  render(true);
  window.scrollTo({ top: 0 });
});
render();
