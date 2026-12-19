// Supabase Edge Function: honeypot-ingest
// Recibe alertas en tiempo real desde tu propio Honeypot (Cowrie SSH / T-Pot / Fail2ban)
// y las inserta en `public.cyber_events` para que el globo 3D dibuje arcos en vivo vía Realtime.
//
// Secretos requeridos en Supabase Dashboard -> Edge Functions -> Secrets:
// - HONEYPOT_WEBHOOK_SECRET (token secreto compartido con tu VPS)
// - SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (automáticos en Supabase)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-honeypot-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const expectedSecret = Deno.env.get('HONEYPOT_WEBHOOK_SECRET');
  const providedSecret = req.headers.get('x-honeypot-secret');
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized webhook secret' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();
    const sourceIp = String(body.source_ip ?? '').trim();
    const userId = body.user_id ?? null;
    const targetLat = Number(body.target_lat ?? -34.6037);
    const targetLon = Number(body.target_lon ?? -58.3816);

    if (!sourceIp) {
      return new Response(JSON.stringify({ error: 'source_ip is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const geoRes = await fetch(`https://ipwho.is/${encodeURIComponent(sourceIp)}`);
    const geo = geoRes.ok ? await geoRes.json() : {};

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const { data, error } = await supabase
      .from('cyber_events')
      .insert({
        user_id: userId,
        source_ip: sourceIp,
        source_lat: typeof geo.latitude === 'number' ? geo.latitude : 50.11,
        source_lon: typeof geo.longitude === 'number' ? geo.longitude : 8.68,
        source_country: geo.country_code ?? '??',
        target_lat: targetLat,
        target_lon: targetLon,
        event_type: body.event_type ?? 'ssh_bruteforce',
        severity: body.severity ?? 'high',
        dest_port: Number(body.dest_port ?? 2222),
        protocol: body.protocol ?? 'TCP',
        payload_summary: body.payload_summary ?? 'Intento de acceso detectado por Honeypot',
        is_public: Boolean(body.is_public ?? false),
      })
      .select()
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true, event: data }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
