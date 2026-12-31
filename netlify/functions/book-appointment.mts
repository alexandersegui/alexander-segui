const SUPABASE_URL = 'https://vclrgnseaurharsfzdmb.supabase.co';
const ALLOWED = new Map([
  ['03759', ['Benidoleig', 0]], ['03790', ['Orba', 0]],
  ['03728', ['Alcalalí', 0]], ['03729', ['Llíber', 0]],
  ['03769', ['Sanet y Negrals', 0]], ['03778', ['Beniarbeig', 0]],
  ['03760', ['Ondara', 0]], ['03795', ['Sagra', 0]],
  ['03750', ['Pedreguer', 0]], ['03700', ['Dénia', 10]],
  ['03780', ['Pego', 10]],
]);

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
function validText(v, max) { return typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max; }

export default async (req: Request) => {
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido.' });
  const key = Netlify.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) return json(503, { error: 'Servicio de reservas no configurado. Contacta con la clínica.' });
  let input: any;
  try { input = await req.json(); } catch { return json(400, { error: 'Solicitud no válida.' }); }

  const postal = String(input.postal_code || '');
  const area = ALLOWED.get(postal);
  const duration = Number(input.duration_minutes);
  const date = String(input.date || '');
  const time = String(input.time || '');
  if (!area || !validText(input.first_name, 80) || !validText(input.surname, 120) ||
      !validText(input.phone, 24) || !validText(input.address, 240) ||
      !validText(input.locality, 100) || ![30, 60].includes(duration) ||
      !/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !/^\\d{2}:\\d{2}$/.test(time) ||
      input.privacy_accepted !== true) return json(400, { error: 'Revisa los datos de la solicitud.' });

  const town = String(input.locality).trim().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
  const expected = area[0].normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
  const accepted = postal === '03769' ? ['sanet y negrals','benimeli','el rafol'].includes(town) : town === expected;
  if (!accepted) return json(400, { error: 'El código postal y la localidad no coinciden.' });

  const [hour, minute] = time.split(':').map(Number);
  if (hour > 23 || minute > 59 || minute % 30 !== 0) return json(400, { error: 'Hora no válida.' });
  const [year, month, day] = date.split('-').map(Number);
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(localAsUtc));
  const part = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const offset = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute')) - localAsUtc;
  const start = new Date(localAsUtc - offset);
  if (!Number.isFinite(start.getTime()) || start.getTime() < Date.now() + 120 * 60000) return json(400, { error: 'La hora elegida ya no está disponible.' });
  const end = new Date(start.getTime() + duration * 60000);
  const base = duration === 30 ? 3000 : 5000;
  const travel = area[1] * 1000;
  const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', prefer: 'return=representation' };

  const customerResponse = await fetch(`${SUPABASE_URL}/rest/v1/customers`, {
    method: 'POST', headers,
    body: JSON.stringify({ first_name: input.first_name.trim(), surname: input.surname.trim(), phone: input.phone.trim(), address: input.address.trim(), locality: input.locality.trim(), postal_code: postal }),
  });
  if (!customerResponse.ok) return json(502, { error: 'No se han podido guardar los datos del cliente. Inténtalo más tarde.' });
  const customers = await customerResponse.json();
  const customerId = customers?.[0]?.id;
  if (!customerId) return json(502, { error: 'No se ha podido crear el registro del cliente.' });

  const bookingResponse = await fetch(`${SUPABASE_URL}/rest/v1/appointments`, {
    method: 'POST', headers,
    body: JSON.stringify({ customer_id: customerId, starts_at: start.toISOString(), ends_at: end.toISOString(), duration_minutes: duration, base_price_cents: base, travel_fee_cents: travel, status: 'pending' }),
  });
  if (!bookingResponse.ok) {
    return bookingResponse.status === 409
      ? json(409, { error: 'Ese horario acaba de ocuparse. Elige otro, por favor.' })
      : json(502, { error: 'No se ha podido guardar la cita. Inténtalo de nuevo.' });
  }
  const appointments = await bookingResponse.json();
  return json(201, { ok: true, reference: appointments?.[0]?.id, status: 'pending', total_price_cents: base + travel });
};
