// Domácnost+ — nezápisová denní kontrola Supabase (Vercel Cron, UTC).
// Žádné service_role klíče, autentizované domácnosti ani data uživatelů.
import { timingSafeEqual } from 'node:crypto';

const SUPABASE_ORIGIN = 'https://hyyehcskthqmncqlechi.supabase.co';
const CHECK_TABLES = Object.freeze(['households', 'profiles', 'household_notes']);
const RESPONSE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function authorized(request, secret) {
  const provided = String(request.headers.get('authorization') || '');
  const expected = 'Bearer ' + secret;
  const actualBytes = Buffer.from(provided);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

export async function GET(request) {
  if (request.method !== 'GET') {
    return Response.json({ ok: false }, { status: 405, headers: RESPONSE_HEADERS });
  }
  // Bez tajného tokenu nikdy neprovádět volání Supabase: fail closed.
  const cronSecret = String(process.env.CRON_SECRET || '');
  if (cronSecret.length < 32) {
    console.error('[supabase-cron] CRON_SECRET není nastavený nebo je příliš krátký');
    return Response.json({ ok: false }, { status: 503, headers: RESPONSE_HEADERS });
  }
  if (!authorized(request, cronSecret)) {
    return Response.json({ ok: false }, { status: 401, headers: RESPONSE_HEADERS });
  }
  const publishableKey = String(process.env.SUPABASE_PUBLISHABLE_KEY || '');
  if (!publishableKey.startsWith('sb_publishable_')) {
    console.error('[supabase-cron] chybí publishable API key');
    return Response.json({ ok: false }, { status: 503, headers: RESPONSE_HEADERS });
  }
  try {
    // POSTGREST GET přes roli anon. RLS vrací nejvýše veřejně dostupná data;
    // žádné řádky se neukládají, nezobrazují ani nezapisují.
    await Promise.all(CHECK_TABLES.map(async (table) => {
      const url = new URL('/rest/v1/' + table, SUPABASE_ORIGIN);
      url.searchParams.set('select', 'id');
      url.searchParams.set('limit', '1');
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          apikey: publishableKey,
          Accept: 'application/json',
          'Cache-Control': 'no-store'
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) throw new Error('PostgREST HTTP ' + response.status);
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error('PostgREST nevydal pole');
    }));
    console.info('[supabase-cron] potvrzené 3 čtecí dotazy');
    return Response.json({ ok: true, reads: CHECK_TABLES.length }, { status: 200, headers: RESPONSE_HEADERS });
  } catch (error) {
    // Záměrně bez response body, API klíčů nebo uživatelských dat v logu.
    console.error('[supabase-cron] databázová kontrola selhala:', error?.name || 'Error');
    return Response.json({ ok: false }, { status: 502, headers: RESPONSE_HEADERS });
  }
}
