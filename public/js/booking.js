import { towns, serviceAreas, settings } from './fixtures.js';
import { quote, money, checkArea } from './booking-rules.js';
import { today, addDays, addMonths, startOfMonth, daysInMonth, weekday, hhmm, longDate, monthName, dayNumber, capitalise } from './dates.js';
import { countries, toInternational } from './countries.js';
import { h, $, $$ } from './dom.js';
import { applyAssets } from './assets.js';

applyAssets();

const STEPS = ['Día y hora', 'Tus datos', 'Zona', 'Revisión'];
let availability = null;
let availabilityError = false;
let dynamicSettings = { horizonDays: 60, minNotice: 120, slotStep: 30, buffer: 30 };
let booked = [], blocks = [], overrides = [];
let recognizedCustomerToken = null;
const lastDay = addDays(today(), 60);
const state = { step: 1, town: null, duration: 30, date: null, time: null, month: startOfMonth(today()) };
const bookingParams = new URLSearchParams(window.location.search);
const presetPostal = (bookingParams.get('postal') || '').replace(/\\D/g, '').slice(0, 5);
const presetLocality = bookingParams.get('locality') || '';
const presetDuration = Number(bookingParams.get('duration'));
if ([30, 60].includes(presetDuration)) state.duration = presetDuration;
const value = (id) => $(`#${id}`).value.trim();
const localParts = value => {
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value));
  const get = type => parts.find(p=>p.type===type)?.value;
  return {date:`${get('year')}-${get('month')}-${get('day')}`,minutes:Number(get('hour'))*60+Number(get('minute'))};
};
function intervalsFor(date) {
  const override=overrides.find(x=>x.service_date===date);
  if(override) return override.is_closed?[]:(override.intervals||[]).map(x=>x.map(Number));
  const wd=weekday(date)%7;
  return (availability?.settings?.weekly_schedule?.[String(wd)]||[]).map(x=>x.map(Number));
}
function slotsFor(date) {
  if(!availability||date<today()||date>addDays(today(),dynamicSettings.horizonDays)) return [];
  const nowParts=localParts(new Date().toISOString());
  const earliest=date===nowParts.date?nowParts.minutes+dynamicSettings.minNotice:0;
  const existing=booked.filter(x=>x.date===date);
  const blocked=blocks.filter(x=>x.date===date);
  const result=[];
  for(const [open,close] of intervalsFor(date)) for(let start=open;start+state.duration<=close;start+=dynamicSettings.slotStep) {
    const end=start+state.duration;
    const clash=existing.some(a=>start<a.end+dynamicSettings.buffer&&end>a.start-dynamicSettings.buffer)||blocked.some(b=>start<b.end&&end>b.start);
    if(!clash&&start>=earliest) result.push(start);
  }
  return result;
}
async function loadAvailability() {
  try {
    const response=await fetch('/.netlify/functions/availability',{headers:{accept:'application/json'}});
    if(!response.ok) throw new Error('availability');
    availability=await response.json();
    const s=availability.settings||{};
    dynamicSettings={horizonDays:Math.min(60,Number(s.booking_horizon_days)||60),minNotice:Number(s.min_notice_minutes??120),slotStep:Number(s.slot_step_minutes??30),buffer:Number(s.buffer_minutes??30)};
    overrides=availability.overrides||[];
    booked=(availability.appointments||[]).map(a=>{const start=localParts(a.starts_at),end=localParts(a.ends_at);return {date:start.date,start:start.minutes,end:end.minutes};});
    blocks=(availability.blocks||[]).map(a=>{const start=localParts(a.starts_at),end=localParts(a.ends_at);return {date:start.date,start:start.minutes,end:end.minutes};});
  } catch { availabilityError=true; }
}

function firstFreeDay() {
  for (let d = today(); d <= lastDay; d = addDays(d, 1)) if (slotsFor(d).length) return d;
  return null;
}

// --- Step 1: service area ---------------------------------------------------
const postal = $('#postal');
const locality = $('#locality');
const areaStatus = $('#area-status');

function fillTownList() {
  const area = serviceAreas.find((a) => a.postalCode === postal.value.trim());
  $('#town-list').replaceChildren(...(area ? area.towns : towns).map((t) => h('option', { value: t.name })));
}

function showArea(result, force) {
  state.town = result.status === 'ok' ? result.town : null;
  const quiet = result.status === 'incomplete' && result.field === 'postal' && !force;
  areaStatus.dataset.status = result.status;
  areaStatus.textContent = quiet
    ? ''
    : result.status === 'ok'
      ? `Llegamos a ${result.town.name}. ${result.town.surcharge ? `El desplazamiento cuesta ${money(result.town.surcharge)}.` : 'El desplazamiento está incluido.'}`
      : result.message;
  $('#next').disabled = result.status === 'out';
  renderSummary();
}

function onAreaInput(e) {
  if (e.target === postal) {
    postal.value = postal.value.replace(/\D/g, '').slice(0, 5);
    fillTownList();
    const area = serviceAreas.find((a) => a.postalCode === postal.value);
    // A postcode with one covered town identifies the locality unambiguously.
    if (postal.value.length === 5 && area?.towns.length === 1) {
      locality.value = area.towns[0].name;
    } else if (postal.value.length === 5 && area && locality.value) {
      const current = towns.find((t) => t.postalCode === postal.value &&
        (t.name.toLowerCase() === locality.value.trim().toLowerCase() ||
         (t.aliases || []).some((alias) => alias.toLowerCase() === locality.value.trim().toLowerCase())));
      if (!current) locality.value = '';
    }
  } else {
    const typed = locality.value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const match = towns.find((t) => {
      const name = t.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const aliases = (t.aliases || []).map((a) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
      return typed && (name === typed || aliases.includes(typed));
    });
    if (match) {
      postal.value = match.postalCode;
      fillTownList();
    }
  }

  const result = checkArea(postal.value, locality.value);
  // While the town is still being typed, a mismatch would be premature.
  if (result.status === 'mismatch' && e.type === 'input' && e.target === locality) {
    showArea({ status: 'incomplete', message: '' }, true);
    return;
  }
  showArea(result, false);
}
for (const input of [postal, locality]) {
  input.addEventListener('input', onAreaInput);
  input.addEventListener('change', onAreaInput);
}

// --- Step 2: duration, day and time ----------------------------------------
function renderDurations() {
  $('#durations').replaceChildren(
    ...[30, 60].map((m) =>
      h('label', { class: 'duration' },
        h('input', { type: 'radio', name: 'duration', value: m, checked: state.duration === m, onchange: () => setDuration(m) }),
        `${m} minutos`,
        h('strong', null, state.town ? money(quote(state.town, m).total) : 'Precio según localidad'))),
  );
}

function setDuration(minutes) {
  state.duration = minutes;
  const free = state.date ? slotsFor(state.date) : [];
  if (!free.includes(state.time)) state.time = null;
  if (!free.length) pickDate(firstFreeDay());
  renderWhen();
}

function pickDate(date) {
  state.date = date;
  state.time = null;
  if (date) state.month = startOfMonth(date);
}

function renderWhen() {
  $('#month-label').textContent = capitalise(monthName(state.month));
  $('#prev-month').disabled = state.month <= startOfMonth(today());
  $('#next-month').disabled = state.month >= startOfMonth(lastDay);

  const days = [];
  for (let i = 0; i < daysInMonth(state.month); i += 1) {
    const date = addDays(state.month, i);
    const free = slotsFor(date).length > 0;
    days.push(
      h('button', {
        type: 'button',
        class: 'day',
        'data-date': date,
        disabled: !free,
        'aria-pressed': String(date === state.date),
        'aria-label': `${longDate(date)}${free ? '' : ', sin huecos'}`,
        style: i === 0 ? { gridColumnStart: String(weekday(date)) } : {},
        onclick: () => {
          pickDate(date);
          renderWhen();
          $(`[data-date="${date}"]`).focus();
        },
      }, dayNumber(date)),
    );
  }
  $('#month-grid').replaceChildren(...days);
  renderSlots();
  renderSummary();
}

function renderSlots() {
  const box = $('#slots');
  if (!state.date) {
    box.replaceChildren(h('p', null, 'Ahora mismo no hay huecos libres para esta duración. Prueba con la otra.'));
    return;
  }
  const free = slotsFor(state.date);
  const group = (title, list) =>
    list.length > 0 && [
      h('h4', null, title),
      h('div', { class: 'slot-list' }, list.map((t) =>
        h('button', {
          type: 'button',
          class: 'slot',
          'data-time': t,
          'aria-pressed': String(t === state.time),
          onclick: () => {
            state.time = t;
            $('#when-error').textContent = '';
            $$('.slot').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.time) === t)));
            renderSummary();
          },
        }, hhmm(t)))),
    ];
  box.replaceChildren(
    ...[
      h('h3', null, capitalise(longDate(state.date))),
      group('Mañana', free.filter((t) => t < 900)),
      group('Tarde', free.filter((t) => t >= 900)),
    ].flat().filter(Boolean),
  );
}

$('#prev-month').addEventListener('click', () => { state.month = addMonths(state.month, -1); renderWhen(); });
$('#next-month').addEventListener('click', () => { state.month = addMonths(state.month, 1); renderWhen(); });

// --- Step 3: personal details ----------------------------------------------
$('#prefix').append(...countries.map((c) => h('option', { value: c.iso, selected: c.iso === 'ES' }, `${c.flag} ${c.name} (+${c.code})`)));

function setError(id, message) {
  const input = $(`#${id}`);
  $(`#${id}-error`).textContent = message;
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  return message ? input : null;
}

function birthDateISO() {
  const raw = value('birth-date').trim();
  const compact = raw.replace(/\D/g, '');
  let day, month, year;
  const separated = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (separated) {
    [, day, month, year] = separated;
  } else if (compact.length === 8) {
    day = compact.slice(0, 2);
    month = compact.slice(2, 4);
    year = compact.slice(4, 8);
  } else {
    return '';
  }
  day = day.padStart(2, '0');
  month = month.padStart(2, '0');
  const iso = year + '-' + month + '-' + day;
  const parsed = new Date(iso + 'T12:00:00');
  return parsed.getFullYear() === Number(year) && parsed.getMonth() + 1 === Number(month) &&
    parsed.getDate() === Number(day) && iso <= today() ? iso : '';
}

$('#birth-date').addEventListener('input', (event) => {
  const input = event.currentTarget;
  const digits = input.value.replace(/\D/g, '').slice(0, 8);
  let formatted = digits;
  if (digits.length > 4) formatted = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
  else if (digits.length > 2) formatted = digits.slice(0, 2) + '/' + digits.slice(2);
  input.value = formatted;
});

let recognitionTimer = null;
let recognitionRequest = 0;
async function recognizeCustomer() {
  const status = $('#customer-match-status');
  const first = value('first-name'), surname = value('surname');
  const requestId = ++recognitionRequest;
  recognizedCustomerToken = null;
  $('#customer-details-fields').hidden = true;
  status.className = 'customer-match-status';
  status.textContent = '';
  if (!first || !surname) return;
  status.textContent = 'Buscando tu ficha…';
  try {
    const response = await fetch('/.netlify/functions/recognize-customer', {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ first_name: first, surname, phone: value('phone') })
    });
    const result = await response.json().catch(() => ({}));
    if (requestId !== recognitionRequest) return;
    if (!response.ok) throw new Error(result.error || 'No se ha podido comprobar.');
    if (result.status === 'existing') {
      recognizedCustomerToken = result.token;
      // Reuse the service area already stored in the customer's record.
      if (result.postal_code && result.locality) {
        postal.value = String(result.postal_code);
        locality.value = String(result.locality);
        fillTownList();
        showArea(checkArea(postal.value, locality.value), true);
      }
      status.classList.add('is-recognized');
      status.innerHTML = '<span aria-hidden="true">✓</span> Cliente registrado';
      $('#customer-details-fields').hidden = true;
    } else if (result.status === 'multiple' || result.status === 'multiple-phone') {
      status.textContent = 'Hemos encontrado varias fichas con ese nombre. Introduce tu teléfono para identificarte.';
      $('#customer-details-fields').hidden = false;
      $('#phone').focus();
    } else {
      status.textContent = 'No encontramos una ficha con ese nombre. Completa tus datos para registrarte.';
      $('#customer-details-fields').hidden = false;
    }
  } catch (error) {
    if (requestId !== recognitionRequest) return;
    status.textContent = error.message || 'No se ha podido comprobar. Completa tus datos para continuar.';
    $('#customer-details-fields').hidden = false;
  }
}
function scheduleCustomerRecognition() {
  clearTimeout(recognitionTimer);
  recognizedCustomerToken = null;
  recognitionRequest += 1;
  $('#customer-details-fields').hidden = true;
  const status = $('#customer-match-status');
  status.className = 'customer-match-status';
  status.textContent = '';
  if (value('first-name') && value('surname')) {
    status.textContent = 'Comprobando…';
    recognitionTimer = setTimeout(recognizeCustomer, 650);
  }
}
for (const id of ['first-name','surname']) $('#' + id).addEventListener('input', scheduleCustomerRecognition);
for (const id of ['first-name','surname']) $('#' + id).addEventListener('change', () => {
  clearTimeout(recognitionTimer);
  recognizeCustomer();
});
$('#phone').addEventListener('input', () => {
  const status = $('#customer-match-status').textContent;
  if (!status.startsWith('Hemos encontrado varias fichas')) return;
  clearTimeout(recognitionTimer);
  recognitionTimer = setTimeout(recognizeCustomer, 500);
});

function checkDetails() {
  if (recognizedCustomerToken) return true;
  const phone = toInternational($('#prefix').value, value('phone'));
  const bad = [
    setError('first-name', value('first-name') ? '' : 'Escribe tu nombre.'),
    setError('surname', value('surname') ? '' : 'Escribe tus apellidos.'),
    setError('phone', phone ? '' : 'Revisa el número: no es válido para el prefijo elegido.'),
    setError('address', value('address').length > 5 ? '' : 'Escribe la calle, el número y, si hace falta, el piso.'),
    setError('email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('email')) ? '' : 'Escribe un correo electrónico válido.'),
    setError('birth-date', birthDateISO() ? '' : 'Escribe una fecha válida en formato DD/MM/AAAA.'),
  ].filter(Boolean);
  if (bad.length) bad[0].focus();
  return bad.length === 0;
}

// --- Step 4: review ---------------------------------------------------------
function reviewRows() {
  const q = quote(state.town, state.duration);
  return [
    ['Fecha', capitalise(longDate(state.date))],
    ['Hora', `${hhmm(state.time)} a ${hhmm(state.time + state.duration)}`],
    ['Nombre', `${value('first-name')} ${value('surname')}`],
    ...(!recognizedCustomerToken ? [
      ['Teléfono', toInternational($('#prefix').value, value('phone'))],
      ['Correo electrónico', value('email')],
      ['Fecha de nacimiento', birthDateISO() ? new Date(birthDateISO()+'T12:00:00').toLocaleDateString('es-ES') : value('birth-date')],
      ['Dirección', value('address') + ', ' + state.town.postalCode + ' ' + state.town.name],
    ] : [['Datos personales', 'Ficha de cliente existente']]),
    ...(value('customer-observations') ? [['Observaciones', value('customer-observations')]] : []),
    ['Precio total', money(q.total)],
  ].map(([label, text]) => h('div', null, h('dt', null, label), h('dd', null, text)));
}

function renderSummary() {
  const { town, duration, date, time } = state;
  const line = (label, text, cls) => h('div', { class: cls }, h('dt', null, label), h('dd', { class: text ? null : 'empty' }, text || 'Sin elegir'));
  const q = town && quote(town, duration);
  $('#summary').replaceChildren(
    ...[
      h('h2', null, 'Tu cita'),
      h('dl', null,
        line('Localidad', state.step > 1 && town && town.name),
        line('Duración', state.step >= 1 && `${duration} minutos`),
        line('Día', state.step >= 1 && date && capitalise(longDate(date))),
        line('Hora', time != null && hhmm(time))),
      q && state.step > 2 && h('dl', { class: 'breakdown' },
        line('Sesión de fisioterapia', money(q.base)),
        line('Desplazamiento', money(q.surcharge)),
        line('Precio total', money(q.total), 'total')),
    ].filter(Boolean),
  );
}

// --- Navigation -------------------------------------------------------------
function goTo(step, focus = true) {
  state.step = step;
  $$('.step').forEach((el) => { el.hidden = Number(el.dataset.step) !== step; });
  $('#progress').textContent = `Paso ${step} de ${STEPS.length}: ${STEPS[step - 1]}`;
  $('#back').hidden = step === 1;
  $('#next').textContent = step === STEPS.length ? 'Enviar solicitud' : 'Continuar';

  if (step === 1) {
    if (!availability && !availabilityError) loadAvailability().then(() => { if (!availabilityError) { if (!state.date) pickDate(firstFreeDay()); renderDurations(); renderWhen(); } });
    if (!state.date && availability) pickDate(firstFreeDay());
    renderDurations();
    renderWhen();
  }
  if (step === 3 && state.town) $('#address-hint').textContent = `Calle, número y piso en ${state.town.name} (${state.town.postalCode}).`;
  if (step === 4) $('#review').replaceChildren(...reviewRows());
  renderSummary();
  if (focus) {
    const heading = $(`[data-step="${step}"] h2`);
    heading.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
}

const canLeave = {
  3() {
    const result = checkArea(postal.value, locality.value);
    showArea(result, true);
    if (result.status !== 'ok') (result.field === 'postal' ? postal : locality).focus();
    return result.status === 'ok';
  },
  1() {
    const ok = state.date && state.time != null;
    $('#when-error').textContent = ok ? '' : 'Elige una hora para continuar.';
    return ok;
  },
  2: checkDetails,
  4() {
    const missing = setError('privacy', $('#privacy').checked ? '' : 'Necesitamos tu aceptación para gestionar la cita.');
    if (missing) missing.focus();
    return !missing;
  },
};

$('#booking').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.step === 3 && value('first-name') && value('surname') && !recognizedCustomerToken &&
      $('#customer-match-status').textContent === 'Comprobando…') {
    clearTimeout(recognitionTimer);
    await recognizeCustomer();
  }
  if (!canLeave[state.step]()) return;
  if (state.step === 1 && !availability) {
    $('#area-status').textContent = 'Consultando disponibilidad…';
    await loadAvailability();
    if (availabilityError) { $('#area-status').textContent = 'No se ha podido consultar el calendario. Inténtalo más tarde.'; return; }
    $('#area-status').textContent = 'Disponibilidad actualizada.';
  }
  if (state.step < STEPS.length) {
    const nextStep = state.step === 2 && recognizedCustomerToken ? 4 : state.step + 1;
    goTo(nextStep);
    return;
  }
  const submitButton = $('#next');
  submitButton.disabled = true;
  submitButton.textContent = 'Enviando solicitud…';
  $('#when-error').textContent = '';
  try {
    const response = await fetch('/.netlify/functions/book-appointment', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        first_name: value('first-name'),
        surname: value('surname'),
        phone: recognizedCustomerToken ? '' : toInternational($('#prefix').value, value('phone')),
        address: recognizedCustomerToken ? '' : value('address'),
        locality: state.town.name,
        postal_code: state.town.postalCode,
        email: recognizedCustomerToken ? '' : value('email').toLowerCase(),
        birth_date: recognizedCustomerToken ? null : birthDateISO(),
        customer_token: recognizedCustomerToken,
        customer_note: value('customer-observations'),
        date: state.date,
        time: hhmm(state.time),
        duration_minutes: state.duration,
        privacy_accepted: $('#privacy').checked
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      $('#submit-error').textContent = result.error || 'No se ha podido enviar la solicitud. Inténtalo de nuevo.';
      return;
    }
    $('#done-review').replaceChildren(...reviewRows());
    $('#done-reference').textContent = 'Referencia de solicitud: ' + result.reference;
    $('#done-message').textContent = 'Tu solicitud se ha guardado correctamente y queda pendiente de confirmación por parte de la clínica.';
    $('#booking').hidden = true;
    $('#summary').hidden = true;
    $('#done').hidden = false;
    $('#done h2').focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  } catch {
    $('#submit-error').textContent = 'No se ha podido conectar con el servicio de reservas. Comprueba tu conexión e inténtalo de nuevo.';
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Enviar solicitud';
  }
});
$('#back').addEventListener('click', () => goTo(state.step === 4 && recognizedCustomerToken ? 2 : state.step - 1));

// --- Start ------------------------------------------------------------------
if (presetPostal) postal.value = presetPostal;
if (presetLocality) locality.value = presetLocality;
if (!presetLocality && presetPostal) {
  const presetArea = serviceAreas.find((area) => area.postalCode === presetPostal);
  if (presetArea?.towns.length === 1) locality.value = presetArea.towns[0].name;
}
fillTownList();
if (presetPostal || presetLocality) showArea(checkArea(postal.value, locality.value), true);
(async () => {
  await loadAvailability();
  if (!availabilityError) pickDate(firstFreeDay());
  goTo(1, false);
  if (availabilityError) { $('#when-error').textContent = 'No se ha podido cargar la disponibilidad. Inténtalo más tarde.'; $('#next').disabled = true; }
  else if (!state.date) { $('#when-error').textContent = 'No hay horarios disponibles en este momento.'; $('#next').disabled = true; }
  renderWhen();
})();
