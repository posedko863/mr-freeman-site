import postgres from "npm:postgres@3.4.7";
const sql=postgres(Deno.env.get("SUPABASE_DB_URL"),{max:1,prepare:false,idle_timeout:10,connect_timeout:5});
const origin="https://posedko863.github.io",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const headers={"Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"apikey","Access-Control-Allow-Methods":"GET,OPTIONS","Vary":"Origin","X-Content-Type-Options":"nosniff"};
Deno.serve(async req=>{
 if(req.headers.get("origin")!==origin)return Response.json({ok:false},{status:403,headers});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="GET"||req.headers.get("apikey")!==apikey)return Response.json({ok:false},{status:401,headers});
 let ok=false;try{const [r]=await sql`select coalesce(last_tick>=clock_timestamp()-interval '12 minutes',false) as fresh from freeman_system.control where singleton`;ok=r?.fresh===true;}catch{}
 return Response.json({ok},{status:ok?200:503,headers});
});
