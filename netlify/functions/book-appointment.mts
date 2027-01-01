const SUPABASE_URL = 'https://vclrgnseaurharsfzdmb.supabase.co';
const ALLOWED = new Map([
  ['03759', ['Benidoleig', 0]], ['03790', ['Orba', 0]],
  ['03728', ['Alcalalí', 0]], ['03729', ['Llíber', 0]],
  ['03769', ['Sanet y Negrals', 0]], ['03778', ['Beniarbeig', 0]],
  ['03760', ['Ondara', 0]], ['03795', ['Sagra', 0]],
  ['03750', ['Pedreguer', 0]], ['03700', ['Dénia', 10]],
  ['03780', ['Pego', 10]],
]);

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
function validText(v: unknown, max: number) {
  return typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
}

async function verifyCustomerToken(token: unknown, secret: string): Promise<string | null> {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !/^[0-9a-f-]{36}$/i.test(parts[0]) || Number(parts[1]) < Math.floor(Date.now()/1000)) return null;
  const payload = parts[0] + '.' + parts[1];
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const expected = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return expected === parts[2] ? parts[0] : null;
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export default async (req: Request) => {
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido.' });
  const key = Netlify.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) return json(503, { error: 'Servicio de reservas no configurado. Contacta con la clínica.' });

  let input: any;
  try { input = await req.json(); } catch { return json(400, { error: 'Solicitud no válida.' }); }

  const existingCustomerId = await verifyCustomerToken(input.customer_token, key);
  let customer = input;
  if (input.customer_token && !existingCustomerId) return json(400, { error: 'No se ha podido validar tu ficha. Vuelve a comprobar tus datos.' });
  if (existingCustomerId) {
    const customerResponse = await fetch(`${SUPABASE_URL}/rest/v1/customers?select=id,first_name,surname,phone,email,birth_date,address&id=eq.${existingCustomerId}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!customerResponse.ok) return json(503, { error: 'No se ha podido recuperar tu ficha. Inténtalo de nuevo.' });
    const rows = await customerResponse.json();
    if (!rows.length) return json(400, { error: 'No se ha podido validar tu ficha. Vuelve a comprobar tus datos.' });
    customer = { ...input, ...rows[0] };
  }
  const postal = String(input.postal_code || '');
  const area = ALLOWED.get(postal);
  const duration = Number(input.duration_minutes);
  const date = String(input.date || '');
  const time = String(input.time || '');
  if (!area || !validText(customer.first_name, 80) || !validText(customer.surname, 120) ||
      (!existingCustomerId && (!validText(customer.phone, 24) || !validText(customer.address, 240) ||
      !validText(customer.email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(customer.email).trim()) ||
      !customer.birth_date)) ||
      !validText(input.locality, 100) || ![30, 60].includes(duration) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) ||
      input.privacy_accepted !== true) return json(400, { error: 'Revisa los datos de la solicitud.' });

  const town = normalize(input.locality.trim());
  const expected = normalize(area[0]);
  const accepted = postal === '03769'
    ? ['sanet y negrals', 'benimeli', 'el rafol'].includes(town)
    : postal === '03795'
      ? ['sagra', 'tormos'].includes(town)
      : town === expected;
  if (!accepted) return json(400, { error: 'El código postal y la localidad no coinciden.' });

  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (calendarCheck.getUTCFullYear() !== year || calendarCheck.getUTCMonth() !== month - 1 ||
      calendarCheck.getUTCDate() !== day || hour > 23 || minute > 59) {
    return json(400, { error: 'Fecha u hora no válida.' });
  }
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(localAsUtc));
  const part = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const offset = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute')) - localAsUtc;
  const start = new Date(localAsUtc - offset);
  const roundTrip = formatter.formatToParts(start);
  const get = (type: string) => Number(roundTrip.find(p => p.type === type)?.value);
  if (get('year') !== year || get('month') !== month || get('day') !== day ||
      get('hour') !== hour || get('minute') !== minute) {
    return json(400, { error: 'Esa hora local no existe por el cambio horario. Elige otra.' });
  }

  // Enforce the live admin-configured availability on the server as well.
  const apiHeaders = { apikey: key, Authorization: `Bearer ${key}` };
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const dayStart = new Date(Date.UTC(year, month - 1, day)).toISOString();
  const dayEnd = new Date(Date.UTC(year, month - 1, day + 1)).toISOString();
  const [settingsResponse, overrideResponse, blocksResponse, appointmentsResponse] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/business_settings?select=weekly_schedule,min_notice_minutes,slot_step_minutes,buffer_minutes,booking_horizon_days&id=eq.true`, { headers: apiHeaders }),
    fetch(`${SUPABASE_URL}/rest/v1/availability_overrides?select=service_date,is_closed,intervals&service_date=eq.${date}`, { headers: apiHeaders }),
    fetch(`${SUPABASE_URL}/rest/v1/availability_blocks?select=starts_at,ends_at&starts_at=lt.${encodeURIComponent(dayEnd)}&ends_at=gt.${encodeURIComponent(dayStart)}`, { headers: apiHeaders }),
    fetch(`${SUPABASE_URL}/rest/v1/appointments?select=starts_at,ends_at&status=in.(pending,confirmed)&starts_at=lt.${encodeURIComponent(dayEnd)}&ends_at=gt.${encodeURIComponent(dayStart)}`, { headers: apiHeaders }),
  ]);
  if (![settingsResponse,overrideResponse,blocksResponse,appointmentsResponse].every(r=>r.ok)) {
    return json(503, { error: 'No se ha podido comprobar la disponibilidad. Inténtalo más tarde.' });
  }
  const [settingRows, overrideRows, blockRows, appointmentRows] = await Promise.all([
    settingsResponse.json(), overrideResponse.json(), blocksResponse.json(), appointmentsResponse.json()
  ]);
  const live = settingRows?.[0] || {};
  const horizon = Math.min(60, Number(live.booking_horizon_days) || 60);
  const minNotice = Number(live.min_notice_minutes ?? 120);
  const buffer = Number(live.buffer_minutes ?? 15);
  const step = Number(live.slot_step_minutes ?? 30);
  const maxDate = new Date(Date.now() + horizon * 86400000);
  if (start.getTime() > maxDate.getTime()) return json(400, { error: 'Esa fecha todavía no está disponible para reservas.' });
  if (start.getTime() < Date.now() + minNotice * 60000) return json(400, { error: 'La hora elegida ya no cumple la antelación mínima.' });
  if (minute % step !== 0) return json(400, { error: 'La hora elegida no coincide con los intervalos de reserva.' });
  const override = overrideRows?.[0];
  const intervals = override
    ? (override.is_closed ? [] : (override.intervals || []).map((x:any)=>x.map(Number)))
    : (live.weekly_schedule?.[String(dayOfWeek)] || []).map((x:any)=>x.map(Number));
  const localStart = hour * 60 + minute;
  const localEnd = localStart + duration;
  const withinHours = intervals.some(([open,close]:number[]) => localStart >= open && localEnd <= close);
  if (!withinHours) return json(409, { error: 'Ese horario ya no está disponible. Elige otro.' });
  const toMinutes = (iso:string) => {
    const parts = formatter.formatToParts(new Date(iso));
    const val = (type:string) => Number(parts.find(p=>p.type===type)?.value);
    return val('hour')*60+val('minute');
  };
  const overlaps = (rows:any[]) => rows.some(row => {
    const rowStart=toMinutes(row.starts_at), rowEnd=toMinutes(row.ends_at);
    return localStart < rowEnd + buffer && localEnd > rowStart - buffer;
  });
  if (overlaps(blockRows || []) || overlaps(appointmentRows || [])) {
    return json(409, { error: 'Ese horario acaba de dejar de estar disponible. Elige otro, por favor.' });
  }

  const base = duration === 30 ? 3000 : 5000;
  const travel = area[1] * 1000;
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'content-type': 'application/json', prefer: 'return=representation',
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/create_booking`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      p_first_name: customer.first_name.trim(),
      p_surname: customer.surname.trim(),
      p_phone: String(customer.phone || ''),
      p_email: String(customer.email || ''),
      p_birth_date: customer.birth_date || null,
      p_address: String(customer.address || input.address || 'Dirección pendiente'),
      p_locality: input.locality.trim(),
      p_postal_code: postal,
      p_customer_note: typeof input.customer_note === 'string' ? input.customer_note.trim().slice(0, 1000) : '',
      p_starts_at: start.toISOString(),
      p_ends_at: new Date(start.getTime() + duration * 60000).toISOString(),
      p_duration_minutes: duration,
      p_base_price_cents: base,
      p_travel_fee_cents: travel,
      p_existing_customer_id: existingCustomerId,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    console.error('Booking RPC failed', { status: response.status, details });
    if (response.status === 409 || details.includes('23P01')) {
      return json(409, { error: 'Ese horario acaba de ocuparse. Elige otro, por favor.' });
    }
    return json(502, { error: 'No se ha podido guardar la cita. Inténtalo de nuevo.' });
  }
  const result = await response.json();
  const booking = Array.isArray(result) ? result[0] : result;
  if (!booking?.appointment_id) return json(502, { error: 'No se ha podido confirmar el registro de la cita.' });
  return json(201, {
    ok: true,
    reference: booking.appointment_id,
    status: 'pending',
    total_price_cents: booking.total_price_cents,
  });
};
