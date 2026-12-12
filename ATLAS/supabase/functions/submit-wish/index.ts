
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
  try {
    const { slug, sender_name = "", body, is_anonymous = false, birthday_year } = await req.json();
    if (!Number.isInteger(birthday_year) || birthday_year < 2000 || birthday_year > 2200) throw new Error("Choose a valid birthday collection year.");
    if (typeof slug !== "string" || !/^[a-z0-9]{6,16}$/.test(slug)) throw new Error("Invalid constellation link.");
    if (typeof body !== "string" || body.trim().length < 1 || body.length > 1200) throw new Error("Message must contain 1–1200 characters.");
    if (typeof sender_name !== "string" || sender_name.length > 50) throw new Error("Name is too long.");
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const db = createClient(url, key);
    const { data: constellation, error: lookupError } = await db.from("atlas_constellations").select("id,birthday_month,birthday_day,birthday_timezone").eq("slug", slug).maybeSingle();
    if (lookupError || !constellation) throw new Error("Constellation not found.");
    // Conservative per-constellation rate limit. Production deployments should additionally
    // apply platform/WAF-level IP throttling and CAPTCHA for high-traffic public links.
    const since = new Date(Date.now() - 60_000).toISOString();
    const { count } = await db.from("atlas_wish_messages").select("id", { count: "exact", head: true }).eq("constellation_id", constellation.id).gte("created_at", since);
    if ((count ?? 0) >= 12) return new Response(JSON.stringify({ error: "This constellation is receiving many messages. Please try again shortly." }), { status: 429, headers: { ...cors, "Content-Type": "application/json" } });
    const { error } = await db.from("atlas_wish_messages").insert({
      birthday_year,
      constellation_id: constellation.id,
      sender_name: is_anonymous ? "" : sender_name.trim(),
      body: body.trim(),
      is_anonymous: !!is_anonymous,
      status: "pending",
    });
    if (error) throw error;
    return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message ?? "Submission failed." }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
