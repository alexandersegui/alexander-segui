import { towns } from './fixtures.js';
import { supabase } from './supabase.js';
import { quote, money, freeSlots, holdsSlot, isPast, closedReason, workingIntervals, blocksOn } from './booking-rules.js';
import { today, addDays, addMonths, startOfWeek, startOfMonth, daysInMonth, weekday, hhmm, longDate, shortDate, monthName, weekdayShort, dayNumber, capitalise } from './dates.js';
import { h, $, $$ } from './dom.js';
import { applyAssets } from './assets.js';

let appointments = [];
const settings = { horizonDays: 45 };
let calendarOverrides = [];
let calendarBlocks = [];
let customerRecords = [];

async function adminSession() {
  const { data: { session } } = await supabase.auth.getSession();
  const allowed = session?.user?.email?.toLowerCase() === 'fisioterapia@alexandersegui.es';
  if (allowed) {
    document.querySelector('#admin-login').hidden = true;
    document.querySelector('.side').hidden = false;
    document.querySelector('.panel').hidden = false;
    return true;
  }
  const login = document.querySelector('#admin-login');
  login.hidden = false;
  const form = document.querySelector('#admin-login-form');
  const email = document.querySelector('#admin-email');
  const password = document.querySelector('#admin-password');
  const message = document.querySelector('#admin-login-error');
  const submit = form.querySelector('button[type="submit"]');
  document.querySelector('#admin-reset-request')?.addEventListener('click', async () => {
    const resetButton = document.querySelector('#admin-reset-request');
    resetButton.disabled = true;
    message.textContent = 'Enviando enlace de recuperación…';
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.value.trim(), {
        redirectTo: `${location.origin}/pages/reset-password.html`,
      });
      if (error) throw error;
      message.textContent = 'Si el correo está registrado, recibirás un enlace para crear una contraseña nueva. Revisa también el correo no deseado.';
    } catch (error) {
      message.textContent = `No se pudo enviar el enlace: ${error?.message || 'error de conexión'}`;
    } finally {
      resetButton.disabled = false;
    }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    message.textContent = 'Comprobando acceso…';
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value,
      });
      if (error) throw error;
      if (data.user?.email?.toLowerCase() !== 'fisioterapia@alexandersegui.es') {
        await supabase.auth.signOut();
        throw new Error('Esta cuenta no tiene permisos de administración.');
      }
      message.textContent = 'Acceso correcto. Abriendo el panel…';
      location.reload();
    } catch (error) {
      message.textContent = `No se pudo iniciar sesión: ${error?.message || 'error de conexión'}`;
      submit.disabled = false;
    }
  });
  return false;
}

if (await adminSession()) {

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
    return { id:row.id, date, start:minutes, duration:row.duration_minutes, base:row.base_price_cents/100, surcharge:row.travel_fee_cents/100, total:row.total_price_cents/100, status:row.status, attended:row.attended ?? null, note:row.customer_note||'', client:{id:customer.id,firstName:customer.first_name,surname:customer.surname,town:matchedTown,address:customer.address,phone:customer.phone} };
  });
}

try {
  await loadAppointments();
  await loadCalendarAvailability();
  await loadCustomers();
} catch (error) {
  const detail = [error?.message, error?.code, error?.details, error?.hint].filter(Boolean).join(' · ');
  document.body.innerHTML = '';
  const main = document.createElement('main');
  main.style.cssText = 'max-width:600px;margin:10vh auto;padding:24px;font:16px system-ui;color:#102b3b';
  const title = document.createElement('h1');
  title.textContent = 'No se han podido cargar los datos';
  const explanation = document.createElement('p');
  explanation.textContent = 'Comprueba la conexión y los permisos de Supabase. No se mostrarán datos ficticios.';
  main.append(title, explanation);
  if (detail) {
    const diagnostic = document.createElement('pre');
    diagnostic.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;background:#f2f5f6;border-radius:8px;font-size:13px';
    diagnostic.textContent = 'Detalle técnico: ' + detail;
    main.append(diagnostic);
  }
  document.body.append(main);
  throw error;
}

applyAssets();

async function loadCalendarAvailability() {
  const [o,b] = await Promise.all([
    supabase.from('availability_overrides').select('*').order('service_date'),
    supabase.from('availability_blocks').select('*').order('starts_at'),
  ]);
  if(o.error||b.error) throw (o.error||b.error);
  calendarOverrides=o.data||[];
  calendarBlocks=(b.data||[]).map(row=>{
    const start=new Date(row.starts_at), end=new Date(row.ends_at);
    const parts=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);
    const values=d=>{const p=parts(d),g=t=>p.find(x=>x.type===t)?.value;return {date:`${g('year')}-${g('month')}-${g('day')}`,minute:Number(g('hour'))*60+Number(g('minute'))};};
    const a=values(start),z=values(end);
    return {...row,date:a.date,start:a.minute,end:z.date===a.date?z.minute:1440};
  });
}
function calendarIntervals(date) {
  const override=calendarOverrides.find(x=>x.service_date===date);
  if(override) return override.is_closed?[]:(override.intervals||[]).map(x=>x.map(Number));
  return workingIntervals(date)||[];
}
function calendarBlocksOn(date) { return calendarBlocks.filter(b=>b.date===date); }
async function openDayAvailability(kind) {
  const date=state.date;
  const existing=calendarOverrides.find(x=>x.service_date===date);
  const dialogTitle=kind==='override'?'Modificar disponibilidad del día':'Bloquear tiempo';
  const dateLabel=h('p',{class:'detail-text'},capitalise(longDate(date)));
  const form=h('form',{class:'calendar-edit-form'});
  let fields=[];
  if(kind==='override') {
    const intervals=h('input',{id:'calendar-intervals',value:(existing?.intervals||calendarIntervals(date)).map(([a,b])=>String(Math.floor(a/60)).padStart(2,'0')+':'+String(a%60).padStart(2,'0')+'-'+String(Math.floor(b/60)).padStart(2,'0')+':'+String(b%60).padStart(2,'0')).join(', '),placeholder:'09:00-14:00, 16:00-19:00'});
    const closed=h('input',{id:'calendar-closed',type:'checkbox',checked:Boolean(existing?.is_closed)});
    const note=h('input',{id:'calendar-note',value:existing?.note||'',placeholder:'Nota interna (opcional)'});
    fields=[h('label',null,'Turnos (HH:MM-HH:MM, separados por comas)',intervals),h('label',{class:'inline-check'},closed,' Cerrar todo el día'),h('label',null,'Nota',note)];
  } else {
    const start=h('input',{id:'calendar-block-start',type:'time',value:'09:00',required:true});
    const end=h('input',{id:'calendar-block-end',type:'time',value:'10:00',required:true});
    const reason=h('input',{id:'calendar-block-reason',value:'No disponible',maxlength:'120'});
    fields=[h('label',null,'Desde',start),h('label',null,'Hasta',end),h('label',null,'Motivo',reason)];
  }
  const message=h('p',{class:'edit-note',role:'status'});
  const save=button('Guardar',async()=>{
    save.disabled=true;
    try {
      if(kind==='override') {
        const closed=$('#calendar-closed').checked;
        const raw=$('#calendar-intervals').value;
        const intervals=raw.split(',').map(x=>x.trim()).filter(Boolean).map(x=>{
          const m=x.match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
          if(!m) throw new Error('Formato inválido. Usa HH:MM-HH:MM.');
          const a=Number(m[1])*60+Number(m[2]),b=Number(m[3])*60+Number(m[4]);
          if(Number(m[1])>23||Number(m[3])>23||Number(m[2])>59||Number(m[4])>59||b<=a||a%15||b%15) throw new Error('Revisa las horas: usa intervalos válidos de 15 minutos.');
          return [a,b];
        });
        if(!closed&&!intervals.length) throw new Error('Añade un turno o cierra el día.');
        const {error}=await supabase.from('availability_overrides').upsert({service_date:date,is_closed:closed,intervals:closed?[]:intervals,note:$('#calendar-note').value.trim(),updated_at:new Date().toISOString()},{onConflict:'service_date'});
        if(error) throw error;
      } else {
        const a=$('#calendar-block-start').value,b=$('#calendar-block-end').value;
        if(!a||!b||b<=a) throw new Error('La hora final debe ser posterior a la inicial.');
        const startMinutes=Number(a.slice(0,2))*60+Number(a.slice(3,5)),endMinutes=Number(b.slice(0,2))*60+Number(b.slice(3,5));
        const conflicts=appointments.filter(x=>x.date===date&&holdsSlot(x)&&startMinutes<endOf(x)&&endMinutes>x.start);
        if(conflicts.length) throw new Error('Esta franja coincide con '+conflicts.length+' cita(s) ya reservada(s). Modifica o cancela esas citas antes de bloquearla.');
        const startAt=new Date(date+'T'+a+':00'),endAt=new Date(date+'T'+b+':00');
        const {error}=await supabase.from('availability_blocks').insert({starts_at:startAt.toISOString(),ends_at:endAt.toISOString(),reason:$('#calendar-block-reason').value.trim()||'No disponible'});
        if(error) throw error;
      }
      await loadCalendarAvailability();
      finish(kind==='override'?'Disponibilidad del día actualizada.':'Bloqueo añadido al calendario.');
    } catch(err) { message.textContent=err.message||'No se pudo guardar.';save.disabled=false; }
  });
  form.append(...fields,message,h('div',{class:'detail-actions'},save,button('Cancelar',()=>dialog.close(),'button-quiet')));
  showDialog(dialogTitle,null,dateLabel,form);
}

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

function exportBillingExcel() {
  const rows = [...appointments]
    .filter(a => a.status === 'confirmed' || a.status === 'pending')
    .sort((a,b) => a.date.localeCompare(b.date) || a.start-b.start);
  const esc = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const data = rows.map(a => [
    a.date, hhmm(a.start), fullName(a), a.client.phone, a.client.town.name,
    a.duration, a.base, a.surcharge, a.total,
    a.status === 'pending' ? 'Pendiente de confirmar' : a.attended === true ? 'Realizada' : a.attended === false ? 'No asistió' : 'Confirmada · asistencia pendiente'
  ]);
  const html = '<html><head><meta charset="UTF-8"></head><body><table><thead><tr>' +
    ['Fecha','Hora','Cliente','Teléfono','Localidad','Duración (min)','Precio base (€)','Desplazamiento (€)','Total (€)','Estado'].map(x=>'<th>'+esc(x)+'</th>').join('') +
    '</tr></thead><tbody>' + data.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join('')+'</tr>').join('') +
    '</tbody></table></body></html>';
  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'facturacion-alexander-segui-' + today() + '.xls';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast('Exportación de facturación preparada.');
}

function viewBilling() {
  const now = today();
  const month = now.slice(0, 7);
  const confirmed = appointments.filter(a => a.status === 'confirmed');
  const attended = confirmed.filter(a => a.attended === true);
  const pending = appointments.filter(a => a.status === 'pending');
  const inMonth = list => list.filter(a => a.date.slice(0, 7) === month);
  const sum = list => list.reduce((total, a) => total + Number(a.total || 0), 0);
  const attendedMonth = inMonth(attended);
  const pendingMonth = inMonth(pending);
  const totalConfirmed = sum(attended);
  const monthConfirmed = sum(attendedMonth);
  const pendingTotal = sum(pending);
  const monthPending = sum(pendingMonth);
  const rows = [...attendedMonth].sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start);
  return [
    heading('Facturación'),
    h('div',{class:'billing-export'},button('Exportar a Excel',exportBillingExcel)),
    h('p',{class:'empty'},'Resumen de importes de las citas. Las cantidades confirmadas son importes de citas confirmadas, no cobros verificados. La exportación incluye citas pendientes y confirmadas, con su estado de asistencia.'),
    h('dl',{class:'figures'},
      ...[
        ['Facturado este mes (asistencias)',money(monthConfirmed)],
        ['Facturado acumulado (asistencias)',money(totalConfirmed)],
        ['Pendiente de confirmar este mes',money(monthPending)],
        ['Pendiente de confirmar total',money(pendingTotal)]
      ].map(([label,amount])=>h('div',null,h('dt',null,label),h('dd',null,amount)))),
    h('section',{class:'billing-detail'},
      h('h2',null,'Citas realizadas este mes'),
      rows.length ? h('div',{class:'requests'},rows.map(a=>h('article',{class:'request'},
        h('div',{class:'request-when'},h('strong',null,capitalise(shortDate(a.date))),h('span',null,hhmm(a.start))),
        h('div',{class:'request-who'},h('strong',null,fullName(a)),h('p',null,a.client.town.name)),
        h('div',{class:'request-price'},h('strong',null,money(a.total))),
        h('div',{class:'request-actions'},button('Ver detalle',()=>openDetail(a),'button-quiet')))))
      : h('p',{class:'empty'},'Todavía no hay citas marcadas como realizadas este mes.'))
  ];
}

function viewSummary() {
  const monday = startOfWeek(today());
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const weekEnd = weekDates[6];
  const inWeek = appointments.filter(a => a.date >= monday && a.date <= weekEnd);
  const confirmed = inWeek.filter(a => a.status === 'confirmed');
  const completed = confirmed.filter(a => a.attended === true);
  const pending = appointments.filter(a => a.status === 'pending');
  const rejected = inWeek.filter(a => a.status === 'rejected');
  const cancelled = inWeek.filter(a => a.status === 'cancelled');
  let free = 0;
  for (const date of weekDates) free += freeSlots(date, 30, appointments).length;
  const next = appointments.filter(a => a.status === 'confirmed' && !isPast(a.date, endOf(a))).sort(byTime)[0];
  const figures = [
    ['Citas completadas', `${completed.length}/${confirmed.length}`],
    ['Solicitudes pendientes', pending.length],
    ['Citas canceladas', cancelled.length],
    ['Citas rechazadas', rejected.length],
    ['Horas de inicio libres', free],
  ];
  const agenda = inWeek.filter(a => holdsSlot(a)).sort(byTime);
  return [
    heading('Resumen'),
    h('p', { class: 'summary-period' }, `Semana actual · ${capitalise(shortDate(monday))} – ${capitalise(shortDate(weekEnd))}`),
    h('dl', { class: 'figures' }, figures.map(([label, n]) => h('div', null, h('dt', null, label), h('dd', null, String(n))))),
    h('div', { class: 'overview' },
      h('section', null,
        h('h2', null, 'Solicitudes pendientes de confirmar'),
        requestList(pending.sort(byTime), 'No hay solicitudes pendientes de confirmar.')),
      h('section', null,
        h('div', { class: 'next' },
          h('h2', null, 'Próxima cita'),
          next
            ? [
                h('p', { class: 'next-when' }, `${capitalise(longDate(next.date))}, ${hhmm(next.start)}`),
                h('p', { class: 'next-where' }, fullName(next), h('br'), `${next.client.address}, ${next.client.town.name}`, h('br'), `${next.duration} minutos, ${money(next.total)}`),
                button('Ver detalle', () => openDetail(next), 'button-light'),
              ]
            : h('p', { class: 'next-where' }, 'No hay próximas citas confirmadas.')),
        h('div', { class: 'agenda' },
          h('h2', null, 'Agenda de la semana'),
          agenda.length ? agenda.map(agendaRow) : h('p', { class: 'empty' }, 'Sin citas esta semana.')))),
  ];
}

function viewStatistics() {
  const months = Number(state.statsMonths || 1);
  const start = addMonths(today().slice(0, 7) + '-01', -(months - 1));
  const rows = appointments.filter(a => a.date >= start && a.date <= today());
  const completed = rows.filter(a => a.status === 'confirmed' && a.attended === true);
  const sum = list => list.reduce((total, a) => total + Number(a.total || 0), 0);
  const uniqueClients = new Set(rows.map(a => a.client.id));
  const allVisitsByClient = new Map();
  for (const appointment of appointments) {
    if (!allVisitsByClient.has(appointment.client.id)) allVisitsByClient.set(appointment.client.id, []);
    allVisitsByClient.get(appointment.client.id).push(appointment);
  }
  const newClients = [...uniqueClients].filter(id => (allVisitsByClient.get(id) || []).filter(a => a.date >= start && a.date <= today()).length === 1 &&
    (allVisitsByClient.get(id) || []).every(a => a.date >= start)).length;
  const recurrentClients = Math.max(0, uniqueClients.size - newClients);
  const cutoff = addDays(today(), -90);
  const inactiveClients = customerRecords.filter(customer => {
    const visits = allVisitsByClient.get(customer.id) || [];
    const lastVisit = visits.reduce((latest, a) => !latest || a.date > latest ? a.date : latest, '');
    const hasFutureBooking = visits.some(a => a.date >= today() && ['pending','confirmed'].includes(a.status));
    return !!lastVisit && lastVisit < cutoff && !hasFutureBooking;
  });
  const averageVisits = uniqueClients.size ? rows.length / uniqueClients.size : 0;
  const localityTotals = new Map();
  for (const appointment of completed) {
    const locality = appointment.client.town?.name || 'Sin localidad';
    const current = localityTotals.get(locality) || { revenue: 0, visits: 0 };
    current.revenue += Number(appointment.total || 0);
    current.visits += 1;
    localityTotals.set(locality, current);
  }
  const topLocalities = [...localityTotals.entries()].sort((a,b) => b[1].revenue - a[1].revenue);
  const monthKeys = [];
  for (let i = months - 1; i >= 0; i--) monthKeys.push(addMonths(today().slice(0, 7) + '-01', -i).slice(0, 7));
  const monthly = monthKeys.map(key => {
    const list = rows.filter(a => a.date.slice(0, 7) === key);
    const done = list.filter(a => a.status === 'confirmed' && a.attended === true);
    return { key, count: list.length, completed: done.length, revenue: sum(done) };
  });
  const maxCount = Math.max(1, ...monthly.map(x => x.count));
  return [
    heading('Estadísticas'),
    h('p', { class: 'summary-period' }, 'Actividad y facturación según las citas registradas. La facturación se calcula con citas confirmadas y asistencia marcada; no verifica cobros reales.'),
    tabs([[1, '1 mes'], [3, '3 meses'], [6, '6 meses'], [12, '1 año']], months, value => { state.statsMonths = value; }, 'Periodo de estadísticas'),
    h('dl', { class: 'figures stats-figures' },
      ...[
        ['Citas registradas', rows.length],
        ['Citas completadas', completed.length],
        ['Clientes diferentes', uniqueClients.size],
        ['Facturación por asistencias', money(sum(completed))],
      ].map(([label, value]) => h('div', null, h('dt', null, label), h('dd', null, String(value))))),
    h('section', { class: 'stats-monthly' },
      h('h2', null, 'Estadísticas de clientes'),
      h('p', { class: 'summary-period' }, 'Nuevos y recurrentes se calculan dentro del periodo seleccionado. Se considera inactivo un cliente sin citas en los últimos 90 días y sin una próxima cita pendiente o confirmada.'),
      h('dl', { class: 'figures stats-figures' },
        ...[
          ['Clientes nuevos', newClients],
          ['Clientes recurrentes', recurrentClients],
          ['Clientes inactivos (+90 días)', inactiveClients.length],
          ['Media de citas por cliente', averageVisits.toFixed(1)],
        ].map(([label, value]) => h('div', null, h('dt', null, label), h('dd', null, String(value))))),
    ),
    h('section', { class: 'stats-monthly' },
      h('h2', null, 'Ingresos por localidad'),
      topLocalities.length
        ? h('div', { class: 'stats-localities' }, topLocalities.map(([locality, data]) =>
            h('article', { class: 'stats-month' },
              h('div', { class: 'stats-month-head' },
                h('strong', null, locality),
                h('span', null, `${data.visits} ${data.visits === 1 ? 'sesión' : 'sesiones'} · ${money(data.revenue)}`)))))
        : h('p', { class: 'empty' }, 'Todavía no hay sesiones completadas en este periodo.')),
    h('section', { class: 'stats-monthly' },
      h('h2', null, 'Desglose mensual'),
      monthly.map(item => h('article', { class: 'stats-month' },
        h('div', { class: 'stats-month-head' },
          h('strong', null, capitalise(monthName(item.key + '-01'))),
          h('span', null, `${item.count} citas · ${item.completed} completadas · ${money(item.revenue)}`)),
        h('div', { class: 'stats-bar-track' }, h('span', { class: 'stats-bar', style: { width: `${item.count / maxCount * 100}%` } }))))),
    h('section', { class: 'stats-monthly' },
      h('h2', null, 'Estado de las citas'),
      h('dl', { class: 'figures' },
        ...[['Pendientes', rows.filter(a=>a.status==='pending').length],['Confirmadas',rows.filter(a=>a.status==='confirmed').length],['Canceladas',rows.filter(a=>a.status==='cancelled').length],['Rechazadas',rows.filter(a=>a.status==='rejected').length]].map(([label,value])=>h('div',null,h('dt',null,label),h('dd',null,String(value)))))),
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
        button(a.attended === true ? 'Asistió ✓' : 'Marcar asistencia', () => openDetail(a), 'button-quiet'),
        button('Enviar confirmación por WhatsApp Business', () => sendConfirmation(a), 'button-quiet'),
        button('Modificar cita', () => openEdit(a), 'button-quiet'),
        button('Cancelar cita', () => openRelease(a), 'button-quiet'),
      ],
      a.status === 'cancelled' && [
        button('Informar de la cancelación por WhatsApp Business', () => sendCancellationNotice(a), 'button-quiet'),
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
  return [h('div', { class: 'list-head' }, heading('Citas confirmadas'), button('Nueva cita', () => openManualBooking())), requestList(upcoming('confirmed'), 'No hay citas confirmadas próximamente.')];
}

async function loadCustomers() {
  const {data,error}=await supabase.from('customers').select('id,first_name,surname,phone,email,birth_date,treatment_area,address,locality,postal_code,created_at').order('created_at',{ascending:false});
  if(error) throw error;
  customerRecords=data||[];
}
function viewCustomers() {
  const search=h('input',{id:'customer-search',type:'search',placeholder:'Buscar por nombre, teléfono, localidad o código postal',autocomplete:'off'});
  const count=h('p',{class:'customer-count'},`${customerRecords.length} clientes registrados`);
  const list=h('div',{id:'customer-results',class:'customer-list'});
  function draw(query='') {
    const term=query.trim().toLocaleLowerCase('es');
    const filtered=customerRecords.filter(x=>[`${x.first_name} ${x.surname}`,x.phone,x.email,x.locality,x.postal_code,x.address].join(' ').toLocaleLowerCase('es').includes(term));
    count.textContent=`${filtered.length} de ${customerRecords.length} clientes`;
    list.replaceChildren(...filtered.map(customer=>{
      const visits=appointments.filter(a=>a.client.id===customer.id).sort(byTime);
      const town=towns.find(t=>t.postalCode===customer.postal_code);
      return h('article',{class:'customer-card'},
        h('div',{class:'customer-main'},
          h('div',null,h('h3',null,`${customer.first_name} ${customer.surname}`),h('p',null,customer.phone),h('p',null,customer.email||'Sin correo electrónico'),h('p',null,`${customer.postal_code} · ${customer.locality||town?.name||'Localidad no indicada'}`)),
          h('span',{class:'customer-visits'},`${visits.length} ${visits.length===1?'cita':'citas'}`)),
        h('div',{class:'customer-actions'},button('Ver ficha',()=>openCustomer(customer,visits))));
    }));
    if(!filtered.length) list.append(h('p',{class:'empty'},term?'No hay clientes que coincidan con la búsqueda.':'Todavía no hay clientes registrados.'));
  }
  search.addEventListener('input',()=>draw(search.value));
  draw();
  return [heading('Clientes'),h('p',{class:'empty'},'Registro de clientes guardados en la base de datos. Desde aquí puedes consultar sus datos y su historial de citas.'),search,count,list];
}
function editCustomer(customer) {
  const field=(label,input)=>h('label',null,label,input);
  const first=h('input',{id:'customer-edit-first',value:customer.first_name||'',maxlength:'80',required:true});
  const surname=h('input',{id:'customer-edit-surname',value:customer.surname||'',maxlength:'120',required:true});
  const phone=h('input',{id:'customer-edit-phone',type:'tel',value:customer.phone||'',maxlength:'24',required:true});
  const email=h('input',{id:'customer-edit-email',type:'email',value:customer.email||'',maxlength:'254'});
  const birth=h('input',{id:'customer-edit-birth',type:'date',value:customer.birth_date||''});
  const address=h('input',{id:'customer-edit-address',value:customer.address||'',maxlength:'240',required:true});
  const postal=h('input',{id:'customer-edit-postal',inputmode:'numeric',value:customer.postal_code||'',maxlength:'5',required:true});
  const locality=h('input',{id:'customer-edit-locality',value:customer.locality||'',maxlength:'120',required:true});
  const treatment=h('textarea',{id:'customer-edit-treatment',maxlength:'2000',placeholder:'Ej.: zona lumbar, cervicales, hombro…'},customer.treatment_area||'');
  const message=h('p',{class:'edit-note',role:'status'});
  const save=button('Guardar ficha',async()=>{
    if(!first.value.trim()||!surname.value.trim()||!phone.value.trim()||!address.value.trim()||!/^\\d{5}$/.test(postal.value.trim())||!locality.value.trim()){
      message.textContent='Completa nombre, apellidos, teléfono y dirección, y revisa el código postal y la población.';return;
    }
    save.disabled=true;
    const patch={first_name:first.value.trim(),surname:surname.value.trim(),phone:phone.value.trim(),email:email.value.trim()||null,birth_date:birth.value||null,address:address.value.trim(),postal_code:postal.value.trim(),locality:locality.value.trim(),treatment_area:treatment.value.trim()||null,updated_at:new Date().toISOString()};
    const {data,error}=await supabase.from('customers').update(patch).eq('id',customer.id).select('id,first_name,surname,phone,email,birth_date,treatment_area,address,locality,postal_code,created_at').single();
    if(error){message.textContent='No se ha podido guardar la ficha: '+error.message;save.disabled=false;return;}
    const index=customerRecords.findIndex(x=>x.id===customer.id);
    if(index>=0) customerRecords[index]=data;
    finish('Ficha de cliente actualizada.');
    openCustomer(data,appointments.filter(a=>a.client.id===data.id).sort(byTime));
  });
  showDialog('Editar ficha del cliente',null,
    h('div',{class:'calendar-edit-form'},field('Nombre',first),field('Apellidos',surname),field('Teléfono',phone),field('Correo electrónico',email),field('Fecha de nacimiento',birth),field('Dirección',address),field('Código postal',postal),field('Población',locality),field('Zona a tratar (texto libre)',treatment),message,
      h('div',{class:'detail-actions'},save,button('Cancelar',()=>openCustomer(customer,appointments.filter(a=>a.client.id===customer.id).sort(byTime)),'button-quiet'))));
}

async function openCustomer(customer,visits) {
  const town=towns.find(t=>t.postalCode===customer.postal_code);
  const rows=[
    ['Nombre',`${customer.first_name} ${customer.surname}`],['Teléfono',customer.phone],
    ['Correo electrónico',customer.email],
    ['Fecha de nacimiento',customer.birth_date?new Date(customer.birth_date+'T12:00:00').toLocaleDateString('es-ES'):'—'],
    ['Dirección',customer.address],['Zona a tratar',customer.treatment_area],
    ['Localidad',customer.locality||town?.name||'—'],['Código postal',customer.postal_code],
    ['Cliente desde',customer.created_at?new Date(customer.created_at).toLocaleDateString('es-ES'):'—'],
  ];
  const notesBox=h('section',{class:'patient-notes'});
  const renderNotes=notes=>{
    notesBox.replaceChildren(h('h3',null,'Seguimiento y evolución'),
      h('p',{class:'detail-text'},'Notas internas, visibles únicamente en administración. Añade una observación por fecha.'),
      notes.length?h('div',{class:'customer-history'},notes.map(n=>h('article',{class:'patient-note'},
        h('strong',null,new Date(n.note_date+'T12:00:00').toLocaleDateString('es-ES')),
        h('p',null,n.content)))):h('p',{class:'empty'},'Todavía no hay observaciones registradas.'));
  };
  showDialog(`${customer.first_name} ${customer.surname}`,null,
    h('dl',{class:'detail-list'},rows.map(([label,value])=>h('div',null,h('dt',null,label),h('dd',null,value||'—')))),
    h('h3',null,'Historial de citas'),
    visits.length?h('div',{class:'customer-history'},visits.map(a=>h('button',{type:'button',class:'agenda-row',onclick:()=>openDetail(a)},h('span',null,`${capitalise(longDate(a.date))} · ${timeRange(a)}`),h('strong',null,STATUS[a.status]||a.status),h('span',null,money(a.total))))):h('p',{class:'empty'},'Este cliente todavía no tiene citas registradas.'),
    notesBox,
    h('div',{class:'detail-actions'},button('Editar ficha',()=>editCustomer(customer),'button-quiet')));
  const {data:notes,error}=await supabase.from('patient_notes').select('id,note_date,content,created_at').eq('customer_id',customer.id).order('note_date',{ascending:false}).order('created_at',{ascending:false});
  if(error){renderNotes([]);notesBox.append(h('p',{class:'edit-note'},'No se pudieron cargar las notas: '+error.message));return;}
  renderNotes(notes||[]);
  const date=h('input',{type:'date',value:today(),required:true});
  const content=h('textarea',{maxlength:'5000',placeholder:'Observaciones de la sesión, evolución, respuesta al tratamiento y próximos objetivos…',required:true});
  const message=h('p',{class:'edit-note',role:'status'});
  const save=button('Guardar observación',async()=>{
    if(!date.value||!content.value.trim()){message.textContent='Indica la fecha y escribe la observación.';return;}
    save.disabled=true;
    const {data:created,error:saveError}=await supabase.from('patient_notes').insert({customer_id:customer.id,note_date:date.value,content:content.value.trim()}).select('id,note_date,content,created_at').single();
    if(saveError){message.textContent='No se ha podido guardar: '+saveError.message;save.disabled=false;return;}
    renderNotes([created,...(notes||[])].sort((a,b)=>b.note_date.localeCompare(a.note_date)));
    content.value='';message.textContent='Observación guardada.';
    save.disabled=false;
  });
  notesBox.append(h('div',{class:'calendar-edit-form'},h('label',null,'Fecha',date),h('label',null,'Observación / evolución',content),message,save));
}


function openManualBooking() {
  const customerMode = h('select', { id: 'manual-customer-mode' },
    h('option', { value: 'existing' }, 'Cliente existente'),
    h('option', { value: 'new' }, 'Cliente nuevo'));
  const existingWrap = h('div', { id: 'manual-existing-wrap' });
  const customerSelect = h('select', { id: 'manual-customer', required: true },
    h('option', { value: '' }, 'Selecciona un cliente'),
    ...customerRecords.map(c => h('option', { value: c.id }, c.first_name + ' ' + c.surname + ' · ' + c.phone)));
  existingWrap.append(h('label', null, 'Cliente registrado', customerSelect));
  const newWrap = h('div', { id: 'manual-new-wrap', hidden: true, class: 'calendar-edit-form' });
  const first = h('input', { id: 'manual-first', maxlength: '80', required: true });
  const surname = h('input', { id: 'manual-surname', maxlength: '120', required: true });
  const phone = h('input', { id: 'manual-phone', type: 'tel', maxlength: '24', required: true });
  const email = h('input', { id: 'manual-email', type: 'email', maxlength: '254' });
  const birthDate = h('input', { id: 'manual-birth-date', type: 'date' });
  const treatmentArea = h('textarea', { id: 'manual-treatment-area', maxlength: '2000', placeholder: 'Ej.: zona lumbar, cervicales, hombro…' });
  const address = h('input', { id: 'manual-address', maxlength: '240', required: true });
  const postal = h('select', { id: 'manual-postal', required: true },
    h('option', { value: '' }, 'Selecciona código postal'),
    ...[...new Set(towns.map(t => t.postalCode))].map(code => h('option', { value: code }, code)));
  const locality = h('select', { id: 'manual-locality', required: true }, h('option', { value: '' }, 'Selecciona localidad'));
  const field = (label, input) => h('label', null, label, input);
  newWrap.append(field('Nombre', first), field('Apellidos', surname), field('Teléfono', phone), field('Correo electrónico', email),
    field('Fecha de nacimiento', birthDate), field('Dirección', address), field('Código postal', postal), field('Localidad', locality),
    field('Zona a tratar (puede completarla Alex o el cliente)', treatmentArea));
  postal.addEventListener('change', () => {
    locality.replaceChildren(h('option', { value: '' }, 'Selecciona localidad'),
      ...towns.filter(t => t.postalCode === postal.value).map(t => h('option', { value: t.name }, t.name)));
  });
  const date = h('input', { id: 'manual-date', type: 'date', min: today(), value: state.date, required: true });
  const time = h('input', { id: 'manual-time', type: 'time', value: '09:00', required: true, step: '900' });
  const duration = h('select', { id: 'manual-duration' },
    h('option', { value: '30' }, '30 minutos'), h('option', { value: '60' }, '60 minutos'));
  const repeat = h('select', { id: 'manual-repeat' },
    h('option', { value: 'once' }, 'Solo esta cita'),
    h('option', { value: 'weekly' }, 'Cada semana'));
  const untilWrap = h('label', { id: 'manual-until-wrap', hidden: true }, 'Repetir hasta',
    h('input', { id: 'manual-until', type: 'date', min: date.value, value: addDays(date.value, 28) }));
  repeat.addEventListener('change', () => { untilWrap.hidden = repeat.value !== 'weekly'; });
  const message = h('p', { class: 'edit-note', role: 'status' });
  const summary = h('p', { class: 'edit-note' }, 'La cita se guardará directamente como confirmada.');
  const save = button('Revisar y reservar', async () => {
    save.disabled = true;
    message.textContent = 'Comprobando disponibilidad…';
    try {
      let customer;
      if (customerMode.value === 'existing') {
        customer = customerRecords.find(c => c.id === customerSelect.value);
        if (!customer) throw new Error('Selecciona un cliente registrado.');
      } else {
        const postalCode = postal.value;
        const town = towns.find(t => t.postalCode === postalCode && t.name === locality.value);
        if (!town || !first.value.trim() || !surname.value.trim() || !phone.value.trim() || !address.value.trim()) {
          throw new Error('Completa todos los datos del cliente y comprueba su localidad.');
        }
        customer = { first_name:first.value.trim(), surname:surname.value.trim(), phone:phone.value.trim(),
          email:email.value.trim()||null, birth_date:birthDate.value||null, treatment_area:treatmentArea.value.trim()||null,
          address:address.value.trim(), locality:town.name, postal_code:postalCode };
      }
      const town = towns.find(t => t.postalCode === customer.postal_code);
      if (!town) throw new Error('La localidad del cliente no está dentro de la zona de servicio.');
      const minutes = Number(duration.value);
      const startDate = date.value;
      const lastDate = repeat.value === 'weekly' ? $('#manual-until').value : startDate;
      if (!startDate || !lastDate || lastDate < startDate) throw new Error('Revisa las fechas de la serie.');
      if (repeat.value === 'weekly' && lastDate > addDays(today(), 60)) throw new Error('La serie no puede superar los próximos 60 días.');
      const [hour, minute] = time.value.split(':').map(Number);
      if (!time.value || minute % 15) throw new Error('Elige una hora en intervalos de 15 minutos.');
      const dates = [];
      for (let d = startDate; d <= lastDate; d = addDays(d, 1)) {
        if (repeat.value === 'once' || weekday(d) === weekday(startDate)) dates.push(d);
      }
      if (!dates.length) throw new Error('No hay fechas que reservar.');
      const [{ data: settingRows, error: settingsError }, { data: overrideRows, error: overridesError },
        { data: blockRows, error: blocksError }] = await Promise.all([
        supabase.from('business_settings').select('weekly_schedule,buffer_minutes').eq('id', true),
        supabase.from('availability_overrides').select('*').gte('service_date', startDate).lte('service_date', lastDate),
        supabase.from('availability_blocks').select('*').gte('ends_at', new Date(startDate + 'T00:00:00').toISOString()).lte('starts_at', new Date(lastDate + 'T23:59:59').toISOString())
      ]);
      if (settingsError || overridesError || blocksError) throw new Error('No se pudo comprobar el horario y los bloqueos.');
      const live = settingRows?.[0] || {};
      const buffer = Number(live.buffer_minutes ?? 30);
      const formatter = new Intl.DateTimeFormat('en-CA', { timeZone:'Europe/Madrid', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
      const candidates = dates.map(d => {
        const startAt = new Date(d + 'T' + time.value + ':00');
        const endAt = new Date(startAt.getTime() + minutes * 60000);
        const parts = formatter.formatToParts(startAt);
        const get = type => parts.find(p => p.type === type)?.value;
        const actualDate = get('year') + '-' + get('month') + '-' + get('day');
        const localStart = Number(get('hour')) * 60 + Number(get('minute'));
        const override = (overrideRows || []).find(x => x.service_date === d);
        const intervals = override ? (override.is_closed ? [] : override.intervals.map(x => x.map(Number)))
          : (live.weekly_schedule?.[String(weekday(d) % 7)] || []);
        const within = intervals.some(([a,b]) => localStart >= Number(a) && localStart + minutes <= Number(b));
        const clash = appointments.some(a => a.date === d && holdsSlot(a) &&
          localStart < endOf(a) + buffer && localStart + minutes > a.start - buffer);
        const blocked = (blockRows || []).some(b => {
          const bs = new Date(b.starts_at), be = new Date(b.ends_at);
          return startAt < new Date(be.getTime() + buffer*60000) && endAt > new Date(bs.getTime() - buffer*60000);
        });
        return { date:d, startAt, endAt, valid: actualDate === d && within && !clash && !blocked && startAt.getTime() > Date.now() };
      });
      const unavailable = candidates.filter(x => !x.valid);
      if (unavailable.length) throw new Error('No se han reservado: ' + unavailable.map(x => x.date).join(', ') + '. Hay fechas pasadas, fuera de horario, bloqueadas u ocupadas. Ajusta la serie para que todas estén libres.');
      const pricing = quote(town, minutes);
      if (customerMode.value === 'new') {
        const { data, error } = await supabase.from('customers').insert(customer).select('id,first_name,surname,phone,email,birth_date,treatment_area,address,locality,postal_code,created_at').single();
        if (error) throw new Error('No se pudo guardar el cliente: ' + error.message);
        customer = data;
        customerRecords.unshift(data);
      }
      const rows = candidates.map(x => ({
        customer_id: customer.id, starts_at:x.startAt.toISOString(), ends_at:x.endAt.toISOString(),
        duration_minutes:minutes, base_price_cents:Math.round(pricing.base*100),
        travel_fee_cents:Math.round(pricing.surcharge*100), status:'confirmed'
      }));
      const { error } = await supabase.from('appointments').insert(rows);
      if (error) throw new Error('No se pudieron guardar las citas. Puede que algún horario se haya ocupado; revisa antes de volver a intentarlo.');
      await loadAppointments();
      finish(candidates.length === 1 ? 'Cita confirmada y guardada.' : candidates.length + ' citas recurrentes confirmadas.');
    } catch (error) {
      message.textContent = error.message || 'No se pudo guardar la cita.';
      save.disabled = false;
    }
  });
  customerMode.addEventListener('change', () => {
    existingWrap.hidden = customerMode.value !== 'existing';
    newWrap.hidden = customerMode.value !== 'new';
  });
  showDialog('Nueva cita', null,
    h('div', { class: 'calendar-edit-form' }, field('Tipo de cliente', customerMode), existingWrap, newWrap,
      field('Fecha', date), field('Hora', time), field('Duración', duration),
      field('Frecuencia', repeat), untilWrap, summary, message,
      h('div', { class: 'detail-actions' }, save, button('Cancelar', () => dialog.close(), 'button-quiet'))));
}

// --- Calendar ---------------------------------------------------------------
const place = (start, end) => ({
  top: `calc(var(--hour) * ${(start - DAY_START) / 60})`,
  height: `calc(var(--hour) * ${(end - start) / 60})`,
});

function dayColumn(date) {
  return h('div', { class: 'column' },
    calendarIntervals(date).map(([open, close]) => h('div', { class: 'open', style: place(open, close) })),
    calendarBlocksOn(date).map((b) => h('div', { class: 'blocked', style: place(b.start, b.end) }, b.reason)),
    appointments.filter((a) => a.date === date && holdsSlot(a)).sort(byTime).map((a) =>
      h('button', {
        type: 'button',
        class: `event event-${a.attended === true && a.status === 'confirmed' ? 'completed' : a.status}${isPast(a.date, endOf(a)) ? ' is-past' : ''}`,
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
    const confirmed = list.filter((a) => a.status === 'confirmed' && a.attended !== true).length;
    const completed = list.filter((a) => a.status === 'confirmed' && a.attended === true).length;
    const pending = list.filter((a) => a.status === 'pending').length;
    const cancelled = list.filter((a) => a.status === 'cancelled').length;
    const rejected = list.filter((a) => a.status === 'rejected').length;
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
        list.map((appointment) => h('span', {
          class: 'month-client-name',
          title: fullName(appointment),
        }, fullName(appointment))),
        confirmed > 0 && h('span', { class: 'status status-confirmed' }, `${confirmed} confirm.`),
        completed > 0 && h('span', { class: 'status status-completed' }, `${completed} realizadas`),
        pending > 0 && h('span', { class: 'status status-pending' }, `${pending} pend.`),
        cancelled > 0 && h('span', { class: 'status status-cancelled' }, `${cancelled} cancel.`),
        rejected > 0 && h('span', { class: 'status status-rejected' }, `${rejected} rechaz.`),
        calendarBlocksOn(date).length > 0 && h('small', null, 'Franja bloqueada')),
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
  const legend = [['', 'Disponible'], ['key-pending', 'Pendiente'], ['key-confirmed', 'Confirmada'], ['key-completed', 'Realizada'], ['key-cancelled', 'Cancelada'], ['key-rejected', 'Rechazada'], ['key-blocked', 'Bloqueado'], ['key-closed', 'No disponible']];

  return [
    heading('Calendario'),
    h('div', { class: 'calendar-quick-actions' }, button('Nueva cita', () => openManualBooking())),
    h('div', { class: 'cal-head' },
      button('Nueva cita', openManualBooking),
      h('h2', { 'aria-live': 'polite' }, title),
      h('div', { class: 'cal-nav' },
        h('button', { type: 'button', 'data-move': '-1', onclick: () => move(-1) }, 'Anterior'),
        h('button', { type: 'button', onclick: () => { state.date = today(); render(); } }, 'Hoy'),
        h('button', { type: 'button', 'data-move': '1', onclick: () => move(1) }, 'Siguiente')),
      h('div', { class: 'calendar-mode-control' },
        tabs([['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']], state.mode, (id) => { state.mode = id; }, 'Vista del calendario'),
        h('select', {
          class: 'calendar-mode-select',
          'aria-label': 'Vista del calendario',
          value: state.mode,
          onchange: (event) => { state.mode = event.target.value; render(); },
        },
          h('option', { value: 'day' }, 'Día'),
          h('option', { value: 'week' }, 'Semana'),
          h('option', { value: 'month' }, 'Mes')))),
    h('ul', { class: 'legend' }, legend.map(([cls, text]) => h('li', null, h('span', { class: `key ${cls}` }), text))),
    state.mode !== 'month' && h('div',{class:'calendar-quick-actions'},
      button('Modificar este día',()=>openDayAvailability('override')),
      button('Bloquear tiempo',()=>openDayAvailability('block'),'button-quiet')) ,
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

function openManualBookingLegacy() {
  if (!customerRecords.length) { toast('Primero registra un cliente.'); location.hash = '#clientes'; return; }
  const customer = h('select', { id: 'manual-customer', required: true }, h('option', { value: '' }, 'Selecciona un cliente'), customerRecords.map(c => h('option', { value: c.id }, c.first_name + ' ' + c.surname + ' · ' + c.postal_code)));
  const date = h('input', { id: 'manual-date', type: 'date', min: today(), max: addDays(today(), 180), value: state.date >= today() ? state.date : today(), required: true });
  const time = h('input', { id: 'manual-time', type: 'time', value: '10:00', step: '900', required: true });
  const duration = h('select', { id: 'manual-duration' }, [30,60].map(m => h('option', { value: m }, m + ' minutos')));
  const recurring = h('input', { id: 'manual-recurring', type: 'checkbox' });
  const until = h('input', { id: 'manual-until', type: 'date', min: date.value, max: addDays(today(), 180), value: addDays(date.value, 28) });
  const untilField = h('label', { class: 'manual-until-field' }, 'Repetir semanalmente hasta', until); untilField.hidden = true;
  recurring.addEventListener('change', () => { untilField.hidden = !recurring.checked; });
  const note = h('p', { class: 'edit-note', role: 'status' });
  const save = button('Guardar cita(s)', async () => {
    const selected = customerRecords.find(c => c.id === customer.value);
    if (!selected || !date.value || !time.value) { note.textContent = 'Selecciona cliente, fecha y hora.'; return; }
    if (recurring.checked && (!until.value || until.value < date.value)) { note.textContent = 'La fecha final debe ser posterior a la primera cita.'; return; }
    const minutes = Number(duration.value);
    const startMinutes = Number(time.value.slice(0,2))*60 + Number(time.value.slice(3,5));
    const town = towns.find(t => t.postalCode === selected.postal_code) || { name: selected.locality, postalCode: selected.postal_code, surcharge: 0 };
    const pricing = quote(town, minutes);
    const dates = [];
    for (let d = date.value; d <= (recurring.checked ? until.value : date.value); d = addDays(d, 7)) dates.push(d);
    if (dates.length > 27) { note.textContent = 'La serie supera el límite de 27 citas.'; return; }
    const conflicts = [];
    for (const d of dates) {
      const end = startMinutes + minutes;
      const inHours = calendarIntervals(d).some(([a,b]) => startMinutes >= a && end <= b);
      const blocked = calendarBlocksOn(d).some(b => startMinutes < b.end && end > b.start);
      const booked = appointments.some(a => a.date === d && holdsSlot(a) && startMinutes < endOf(a) + 30 && end > a.start - 30);
      if (!inHours || blocked || booked) conflicts.push(d);
    }
    if (conflicts.length) { note.textContent = 'No se ha guardado. Horarios no disponibles: ' + conflicts.map(d => shortDate(d)).join(', '); return; }
    save.disabled = true;
    const rows = dates.map(d => { const startAt = new Date(d + 'T' + time.value + ':00'); const endAt = new Date(startAt.getTime() + minutes*60000); return { customer_id:selected.id, starts_at:startAt.toISOString(), ends_at:endAt.toISOString(), duration_minutes:minutes, base_price_cents:Math.round(pricing.base*100), travel_fee_cents:Math.round(pricing.surcharge*100), status:'confirmed' }; });
    const { error } = await supabase.from('appointments').insert(rows);
    if (error) { save.disabled = false; note.textContent = 'No se ha podido guardar: ' + (error.message || 'horario ocupado'); return; }
    await loadAppointments(); finish(dates.length === 1 ? 'Cita creada y confirmada.' : dates.length + ' citas recurrentes creadas y confirmadas.');
  });
  showDialog('Nueva cita', null, h('p', { class:'detail-text' }, 'Reserva para un cliente registrado. Las citas se guardarán como confirmadas.'),
    h('div', { class:'manual-booking-form' },
      h('label', null, 'Cliente', customer), h('label', null, 'Fecha', date), h('label', null, 'Hora', time), h('label', null, 'Duración', duration),
      h('label', { class:'inline-check' }, recurring, ' Repetir cada semana'), untilField, note,
      h('div', { class:'detail-actions' }, save, button('Cancelar', () => dialog.close(), 'button-quiet'))));
}
async function setAttendance(a, attended) {
  const { error } = await supabase.from('appointments').update({ attended, updated_at: new Date().toISOString() }).eq('id', a.id);
  if (error) { toast('No se pudo guardar la asistencia. Comprueba la migración de asistencia.'); return; }
  a.attended = attended;
  finish(attended ? 'Asistencia registrada: el cliente ha asistido.' : 'Registrado: el cliente no ha asistido.');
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
    h('div', { class: 'detail-actions' },
      a.status === 'confirmed' && h('section',{class:'attendance-actions'},
        h('p',null,'Asistencia del cliente: ',a.attended === true ? 'Asistió' : a.attended === false ? 'No asistió' : 'Pendiente de registrar'),
        h('div',{class:'attendance-buttons'},
          button('Asistió',()=>setAttendance(a,true),a.attended===true?'button button-attended is-selected':'button button-quiet button-attended'),
          button('No asistió',()=>setAttendance(a,false),a.attended===false?'button button-missed is-selected':'button button-quiet button-missed'))),
      a.status === 'confirmed' && button('Enviar confirmación por WhatsApp', () => sendConfirmation(a), 'button-whatsapp'),
      editable && a.status === 'pending' && button('Confirmar cita', () => setStatus(a, 'confirmed')),
      h('div',{class:'detail-secondary-actions'},
        editable && button('Modificar cita', () => openEdit(a), 'button-quiet'),
        editable && button(a.status === 'pending' ? 'Rechazar cita' : 'Cancelar cita', () => openRelease(a), 'button-quiet button-cancel'))));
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
  // Open the real WhatsApp URL synchronously during the tap; Android browsers can leave
  // an about:blank tab stranded when navigation happens only after the database request.
  const digits = status === 'confirmed' ? whatsappPhone(a.client.phone) : '';
  const whatsappTab = status === 'confirmed' && digits
    ? window.open(whatsappUrl(a, digits), '_blank')
    : null;
  const { error } = await supabase.from('appointments').update({ status, updated_at: new Date().toISOString() }).eq('id', a.id);
  if (error) {
    if (whatsappTab && !whatsappTab.closed) whatsappTab.close();
    toast('No se ha podido guardar el cambio. Inténtalo de nuevo.');
    return;
  }
  a.status = status;
  finish({
    confirmed: `Cita de ${a.client.firstName} confirmada.`,
    rejected: 'Solicitud rechazada. El hueco vuelve a estar libre.',
    cancelled: 'Cita cancelada. El hueco vuelve a estar libre.',
  }[status]);
  if (status === 'confirmed') {
    if (!digits) {
      toast('Cita confirmada, pero el teléfono del cliente no es válido.');
      return;
    }
    if (whatsappTab) whatsappTab.location.href = whatsappUrl(a, digits);
    else toast('Cita confirmada. Pulsa «Enviar confirmación por WhatsApp Business» en el detalle para abrir el mensaje.');
  }
}

function whatsappPhone(rawPhone) {
  let phone = String(rawPhone || '').trim().replace(/[^\d+]/g, '');
  if (phone.startsWith('00')) phone = '+' + phone.slice(2);
  if (!phone.startsWith('+')) phone = '+34' + phone.replace(/^0+/, '');
  return phone.replace(/\D/g, '');
}

function whatsappUrl(a, digits) {
  const message = `Hola ${a.client.firstName}, te confirmamos tu cita de fisioterapia a domicilio con Alexander Segui.\n\nFecha: ${capitalise(longDate(a.date))}\nHora: ${timeRange(a)}\nDuración: ${a.duration} minutos\nPrecio total: ${money(a.total)}\n\n¡Gracias!`;
  const encoded = encodeURIComponent(message);
  const fallback = `https://wa.me/${digits}?text=${encoded}`;
  // Android: target WhatsApp Business explicitly by package name.
  // Other platforms: use WhatsApp's universal link.
  if (/Android/i.test(navigator.userAgent)) {
    return `intent://send?phone=${digits}&text=${encoded}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
  }
  return fallback;
}

/** Re-send the confirmation message for an appointment that is already confirmed. */
function sendConfirmation(a) {
  const digits = whatsappPhone(a.client.phone);
  if (!digits) { toast('El cliente no tiene un teléfono válido.'); return; }
  window.location.href = whatsappUrl(a, digits);
}

/** Open a ready-to-send WhatsApp Business message informing the client of cancellation. */
function sendCancellationNotice(a) {
  const digits = whatsappPhone(a.client.phone);
  if (!digits) { toast('El cliente no tiene un teléfono válido.'); return; }
  const message = `Hola ${a.client.firstName}, te informamos de que tu cita de fisioterapia a domicilio con Alexander Segui, prevista para el ${capitalise(longDate(a.date))} a las ${hhmm(a.start)}, ha sido cancelada.\n\nSentimos las molestias. Si deseas concertar otra cita, puedes responder a este mensaje.\n\nAlexander Segui Fisioterapia`;
  const encoded = encodeURIComponent(message);
  const fallback = `https://wa.me/${digits}?text=${encoded}`;
  const url = /Android/i.test(navigator.userAgent)
    ? `intent://send?phone=${digits}&text=${encoded}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=${encodeURIComponent(fallback)};end`
    : fallback;
  window.location.href = url;
}

function viewAvailability() {
  const root = h('section', { class: 'availability-settings' },
    heading('Disponibilidad y configuración'),
    h('p', { class: 'empty' }, 'Configura el horario habitual y crea excepciones o bloqueos para fechas concretas. Los cambios se guardan en la base de datos.'),
    h('h2', null, 'Horario habitual semanal'),
    h('p', null, 'Introduce los turnos de cada día en formato HH:MM-HH:MM, separados por comas. Ejemplo: 09:00-14:00, 16:00-20:00. Deja vacío si no trabaja ese día.'),
    h('form', { id: 'weekly-form' },
      ...[['1','Lunes'],['2','Martes'],['3','Miércoles'],['4','Jueves'],['5','Viernes'],['6','Sábado'],['0','Domingo']].map(([day,label]) =>
        h('div', { class: 'availability-day' }, h('label', { for: 'weekday-'+day }, label),
          h('input', { id: 'weekday-'+day, name: day, placeholder: '09:00-14:00, 16:00-20:00', autocomplete: 'off' }))),
      h('div', { class: 'availability-options' },
        h('label', null, 'Antelación mínima (minutos)', h('input', { name: 'notice', type: 'number', min: '0', max: '10080', value: '120' })),
        h('label', null, 'Separación entre inicios (minutos)', h('select', { name: 'step' }, [15,30,60].map(n=>h('option',{value:String(n),selected:n===30},String(n))))),
        h('label', null, 'Margen entre citas (minutos)', h('input', { name: 'buffer', type: 'number', min: '0', max: '120', value: '30' }))),
      h('button', { class: 'button', type: 'submit' }, 'Guardar horario habitual')),
    h('hr'),
    h('h2', null, 'Modificar un día concreto'),
    h('p', null, 'La configuración de esta fecha sustituye el horario habitual. Puedes cerrar el día o definir otros turnos.'),
    h('form', { id: 'override-form' },
      h('label', null, 'Fecha', h('input', { name: 'date', type: 'date', required: true })),
      h('label', null, 'Turnos (HH:MM-HH:MM, separados por comas)', h('input', { name: 'intervals', placeholder: '10:00-13:00, 15:00-18:00' })),
      h('label', null, h('input', { name: 'closed', type: 'checkbox' }), ' Cerrar todo el día'),
      h('label', null, 'Nota interna', h('input', { name: 'note', maxlength: '160', placeholder: 'Motivo o recordatorio (opcional)' })),
      h('button', { class: 'button', type: 'submit' }, 'Guardar excepción')),
    h('div', { id: 'overrides-list' }),
    h('hr'),
    h('h2', null, 'Bloquear una franja'),
    h('form', { id: 'block-form' },
      h('label', null, 'Desde', h('input', { name: 'start', type: 'datetime-local', required: true })),
      h('label', null, 'Hasta', h('input', { name: 'end', type: 'datetime-local', required: true })),
      h('label', null, 'Motivo', h('input', { name: 'reason', maxlength: '120', value: 'No disponible' })),
      h('button', { class: 'button', type: 'submit' }, 'Crear bloqueo')),
    h('div', { id: 'blocks-list' }),
    h('p', { id: 'availability-message', role: 'status' }));
  $('#vista').replaceChildren(...viewCalendar(), root);
  const message = $('#availability-message');
  const weekly = $('#weekly-form');
  const override = $('#override-form');
  const block = $('#block-form');
  const parseIntervals = raw => raw.split(',').map(s=>s.trim()).filter(Boolean).map(s=>{
    const m=s.match(/^(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})$/);
    if(!m) throw new Error('Usa el formato HH:MM-HH:MM en cada turno.');
    const start=Number(m[1])*60+Number(m[2]), end=Number(m[3])*60+Number(m[4]);
    if(Number(m[1])>23||Number(m[3])>23||Number(m[2])>59||Number(m[4])>59||end<=start||start%15||end%15) throw new Error('Revisa las horas: deben ser válidas, de 15 en 15 minutos y con fin posterior al inicio.');
    return [start,end];
  });
  const fmt = n => String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const intervalsText = arr => (arr||[]).map(([a,b])=>fmt(Number(a))+'-'+fmt(Number(b))).join(', ');
  async function load() {
    const [{data:settingsRow,error:e1},{data:overrides,error:e2},{data:blocks,error:e3}] = await Promise.all([
      supabase.from('business_settings').select('weekly_schedule,min_notice_minutes,slot_step_minutes,buffer_minutes').eq('id',true).single(),
      supabase.from('availability_overrides').select('*').gte('service_date',today()).order('service_date').limit(60),
      supabase.from('availability_blocks').select('*').gte('ends_at',new Date().toISOString()).order('starts_at').limit(100)
    ]);
    if(e1||e2||e3){message.textContent='No se ha podido leer la configuración. Comprueba que has ejecutado la migración SQL de disponibilidad.';return;}
    const schedule=settingsRow.weekly_schedule||{};
    for(const day of ['1','2','3','4','5','6','0']) weekly.elements[day].value=intervalsText(schedule[day]);
    weekly.elements.notice.value=settingsRow.min_notice_minutes??120;
    weekly.elements.step.value=String(settingsRow.slot_step_minutes??30);
    weekly.elements.buffer.value=settingsRow.buffer_minutes??30;
    $('#overrides-list').replaceChildren(h('h3',null,'Excepciones guardadas'),...(overrides||[]).map(row=>
      h('div',{class:'availability-entry'},h('span',null,row.service_date+' · '+(row.is_closed?'Cerrado':intervalsText(row.intervals))+(row.note?' · '+row.note:'')),
        h('button',{type:'button',class:'button button-quiet',onclick:async()=>{const {error}=await supabase.from('availability_overrides').delete().eq('id',row.id);message.textContent=error?'No se pudo eliminar.':'Excepción eliminada.';await load();}},'Eliminar'))));
    $('#blocks-list').replaceChildren(h('h3',null,'Bloqueos guardados'),...(blocks||[]).map(row=>
      h('div',{class:'availability-entry'},h('span',null,new Date(row.starts_at).toLocaleString('es-ES')+' – '+new Date(row.ends_at).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})+' · '+row.reason),
        h('button',{type:'button',class:'button button-quiet',onclick:async()=>{const {error}=await supabase.from('availability_blocks').delete().eq('id',row.id);message.textContent=error?'No se pudo eliminar.':'Bloqueo eliminado.';await load();}},'Eliminar'))));
  }
  weekly.addEventListener('submit',async e=>{
    e.preventDefault();try{
      const schedule={};for(const day of ['1','2','3','4','5','6','0'])schedule[day]=parseIntervals(weekly.elements[day].value);
      const {error}=await supabase.from('business_settings').update({weekly_schedule:schedule,min_notice_minutes:Number(weekly.elements.notice.value),slot_step_minutes:Number(weekly.elements.step.value),buffer_minutes:Number(weekly.elements.buffer.value),updated_at:new Date().toISOString()}).eq('id',true);
      message.textContent=error?'No se ha podido guardar el horario.':'Horario habitual guardado.';
    }catch(err){message.textContent=err.message;}
  });
  override.addEventListener('submit',async e=>{
    e.preventDefault();try{
      const date=override.elements.date.value;if(!date)throw new Error('Selecciona una fecha.');
      const closed=override.elements.closed.checked, intervals=closed?[]:parseIntervals(override.elements.intervals.value);
      if(!closed&&!intervals.length)throw new Error('Añade al menos un turno o marca el día como cerrado.');
      const {error}=await supabase.from('availability_overrides').upsert({service_date:date,is_closed:closed,intervals,note:override.elements.note.value.trim(),updated_at:new Date().toISOString()},{onConflict:'service_date'});
      message.textContent=error?'No se ha podido guardar la excepción.':'Excepción guardada.';if(!error)await load();
    }catch(err){message.textContent=err.message;}
  });
  block.addEventListener('submit',async e=>{
    e.preventDefault();const start=new Date(block.elements.start.value),end=new Date(block.elements.end.value);
    if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start){message.textContent='La hora final debe ser posterior a la inicial.';return;}
    const {error}=await supabase.from('availability_blocks').insert({starts_at:start.toISOString(),ends_at:end.toISOString(),reason:block.elements.reason.value.trim()||'No disponible'});
    message.textContent=error?'No se ha podido crear el bloqueo.':'Bloqueo creado.';if(!error)await load();
  });
  load();
}

// --- Routing ----------------------------------------------------------------
const views = { resumen: viewSummary, estadisticas: viewStatistics, facturacion: viewBilling, calendario: viewAvailability, solicitudes: viewRequests, confirmadas: viewConfirmed, clientes: viewCustomers };

let current = 'resumen';

function render(focusHeading = false) {
  const requested = location.hash.slice(1);
  if (views[requested] || !requested) current = requested || 'resumen';
  const id = current;
  $('#vista').replaceChildren(...views[id]());
  $('#pending-badge').textContent = String(upcoming('pending').length || '');
  $('#admin-nav a').forEach((link) => {
    if (link.hash === `#${id}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const mobileNav = $('#mobile-admin-nav');
  if (mobileNav) mobileNav.value = id;
  if (focusHeading) $('#vista h1').focus({ preventScroll: true });
}

$('#mobile-admin-nav')?.addEventListener('change', (event) => {
  location.hash = event.target.value;
});

window.addEventListener('hashchange', () => {
  if (location.hash === '#vista') return;
  render(true);
  window.scrollTo({ top: 0 });
});
render();
}