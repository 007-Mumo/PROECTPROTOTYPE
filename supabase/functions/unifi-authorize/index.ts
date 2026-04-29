import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * UniFi Controller authorize-guest STUB.
 * In production, this function would:
 *   1. POST {UNIFI_URL}/api/login with admin credentials
 *   2. POST {UNIFI_URL}/api/s/{site}/cmd/stamgr {cmd:'authorize-guest', mac, minutes}
 *
 * For now: marks the portal_session as authorized and stores a stub response.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { session_id, duration_minutes, mac_address } = await req.json();
    if (!session_id) {
      return new Response(JSON.stringify({ error: "missing session_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("UniFi authorize-guest stub:", { session_id, duration_minutes, mac_address });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { error } = await supabase
      .from("portal_sessions")
      .update({
        authorized_at: new Date().toISOString(),
        mac_address: mac_address ?? null,
        unifi_response: { stub: true, authorized: true, minutes: duration_minutes },
      })
      .eq("id", session_id);

    if (error) throw error;

    return new Response(JSON.stringify({ ok: true, authorized: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    console.error("unifi-authorize error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});