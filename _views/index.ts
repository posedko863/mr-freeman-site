import postgres from "npm:postgres@3.4.7";

const site = "https://posedko863.github.io";
const key = "sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const db = Deno.env.get("SUPABASE_DB_URL");
if (!db) throw new Error("Missing database configuration");
const sql = postgres(db, { max: 1, prepare: false, connect_timeout: 5, idle_timeout: 20 });

Deno.serve(async (request) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": site,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "apikey",
    "Vary": "Origin",
  };
  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers });
  if (request.headers.get("origin") !== site) return reply({ error: "forbidden" }, 403);
  if (request.method === "OPTIONS") return new Response(null, {status: 204, headers});
  if (request.headers.get("apikey") !== key) return reply({ error: "unauthorized" }, 401);
  if (!["GET", "POST"].includes(request.method)) return reply({ error: "method_not_allowed" }, 405);

  try {
    const rows = request.method === "POST"
      ? await sql`
        with current_minute as (select date_trunc('minute', now()) as value)
        update freeman_stats.views as v
        set total = v.total + case when v.window_minute = m.value and v.window_count >= 120 then 0 else 1 end,
            window_count = case when v.window_minute = m.value then least(v.window_count + 1, 120) else 1 end,
            window_minute = greatest(v.window_minute, m.value)
        from current_minute m
        where v.id = 1
        returning v.total::text as total`
      : await sql`select total::text as total from freeman_stats.views where id = 1`;
    if (!rows[0]) return reply({ error: "unavailable" }, 503);
    return reply({ total: rows[0].total });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
});
