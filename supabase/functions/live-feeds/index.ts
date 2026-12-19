// Supabase Edge Function: live-feeds
// Proxy gratuito ($0) para evitar CORS y centralizar caché de fuentes abiertas:
// - earthquakes: USGS GeoJSON (últimas 24h M2.5+)
// - eonet: NASA EONET (incendios, tormentas, volcanes abiertos)
// - satellites: CelesTrak TLE (estaciones espaciales + satélites visibles)
// - flights: adsb.lol (vuelos ADS-B en vivo por lat/lon/dist)
// - cables: TeleGeography (red mundial de cables submarinos)
// - threats: abuse.ch Feodo Tracker (IPs C2 activas geolocalizadas)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const feed = url.searchParams.get('feed') ?? 'earthquakes';

    if (feed === 'earthquakes') {
      const res = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson');
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' },
      });
    }

    if (feed === 'eonet') {
      const res = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=40');
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
      });
    }

    if (feed === 'satellites') {
      const res = await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle');
      const text = await res.text();
      return new Response(JSON.stringify({ tle: text }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=1800' },
      });
    }

    if (feed === 'flights') {
      const lat = Number(url.searchParams.get('lat') ?? '-34.6037');
      const lon = Number(url.searchParams.get('lon') ?? '-58.3816');
      const dist = Math.min(250, Math.max(25, Number(url.searchParams.get('dist') ?? '200')));
      const res = await fetch(`https://api.adsb.lol/v2/lat/${lat.toFixed(3)}/lon/${lon.toFixed(3)}/dist/${dist}`);
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=15' },
      });
    }

    if (feed === 'cables') {
      const res = await fetch('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json');
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' },
      });
    }

    if (feed === 'threats') {
      const res = await fetch('https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json');
      const raw = res.ok ? await res.json() : [];
      return new Response(JSON.stringify({ items: Array.isArray(raw) ? raw.slice(0, 12) : [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600' },
      });
    }

    return new Response(JSON.stringify({ error: `Feed no soportado: ${feed}` }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
