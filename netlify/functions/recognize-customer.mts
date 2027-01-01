const SUPABASE_URL = 'https://vclrgnseaurharsfzdmb.supabase.co';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
function norm(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
async function sign(payload: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export default async (req: Request) => {
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido.' });
  const key = Netlify.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) return json(503, { error: 'Servicio no disponible.' });
  let input: any;
  try { input = await req.json(); } catch { return json(400, { error: 'Solicitud no válida.' }); }
  const first = typeof input.first_name === 'string' ? input.first_name.trim() : '';
  const surname = typeof input.surname === 'string' ? input.surname.trim() : '';
  if (!first || first.length > 80 || !surname || surname.length > 120) return json(400, { error: 'Introduce nombre y apellidos.' });

  // Compare normalized names locally so PostgREST's accent-sensitive filters
  // cannot exclude matches such as "Álvaro" vs "alvaro".
  const params = new URLSearchParams({ select: 'id,first_name,surname,phone,locality,postal_code', order: 'id.asc' });
  const rows: any[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/customers?${params}`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Range: `${offset}-${offset + pageSize - 1}`,
        'Range-Unit': 'items'
      }
    });
    if (!response.ok) {
      const details = await response.text();
      console.error('Customer recognition query failed', { status: response.status, details });
      return json(503, { error: 'No se ha podido comprobar el registro. Inténtalo de nuevo.' });
    }
    const page = await response.json() as any[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  const matches = rows.filter(row => norm(row.first_name) === norm(first) && norm(row.surname) === norm(surname));
  if (!matches.length) return json(200, { status: 'new' });
  if (matches.length > 1) {
    const phone = typeof input.phone === 'string' ? input.phone.replace(/\s/g, '') : '';
    if (!phone) return json(200, { status: 'multiple' });
    const exact = matches.filter(row => String(row.phone).replace(/\s/g, '') === phone);
    if (exact.length !== 1) return json(200, { status: 'multiple-phone' });
    matches.splice(0, matches.length, exact[0]);
  }
  const expires = Math.floor(Date.now() / 1000) + 15 * 60;
  const payload = matches[0].id + '.' + expires;
  const token = payload + '.' + await sign(payload, key);
  return json(200, { status: 'existing', token, locality: matches[0].locality, postal_code: matches[0].postal_code });
};
