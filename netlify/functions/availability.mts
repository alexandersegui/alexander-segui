const SUPABASE_URL = 'https://vclrgnseaurharsfzdmb.supabase.co';
function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
}
export default async (req: Request) => {
  if(req.method!=='GET') return json(405,{error:'Método no permitido.'});
  const key=Netlify.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!key) return json(503,{error:'Disponibilidad temporalmente no disponible.'});
  const headers={apikey:key,Authorization:`Bearer ${key}`};
  const from=new Date();
  const to=new Date(from.getTime()+60*86400000);
  const iso=(d:Date)=>d.toISOString();
  const queries=[
    'business_settings?select=weekly_schedule,min_notice_minutes,slot_step_minutes,buffer_minutes,booking_horizon_days&id=eq.true',
    `availability_overrides?select=service_date,is_closed,intervals&service_date=gte.${iso(from).slice(0,10)}&service_date=lte.${iso(to).slice(0,10)}`,
    `availability_blocks?select=starts_at,ends_at&ends_at=gte.${encodeURIComponent(iso(from))}&starts_at=lte.${encodeURIComponent(iso(to))}`,
    `appointments?select=starts_at,ends_at,status&status=in.(pending,confirmed)&starts_at=lte.${encodeURIComponent(iso(to))}&ends_at=gte.${encodeURIComponent(iso(from))}`
  ];
  try {
    const results=await Promise.all(queries.map(async (q,index)=>{
      const response=await fetch(`${SUPABASE_URL}/rest/v1/${q}`,{headers});
      if(!response.ok) {
        const detail=await response.text();
        console.error('Availability query failed', {index,status:response.status,detail});
        throw new Error('Supabase availability query failed: '+index);
      }
      return response.json();
    }));
    return json(200,{settings:results[0]?.[0]||{},overrides:results[1]||[],blocks:results[2]||[],appointments:results[3]||[]});
  } catch (error) {
    console.error('Availability endpoint failed', error);
    return json(502,{error:'No se ha podido consultar la disponibilidad.'});
  }
};
