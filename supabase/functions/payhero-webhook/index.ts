import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * PayHero webhook receiver.
 * Public endpoint (no JWT) — secured by HMAC signature header in production.
 * STUB: external HTTP calls are not made here; we just upsert the transaction
 * and trigger the unifi-authorize function.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const payload = await req.json().catch(() => ({}));
    console.log("PayHero webhook received:", JSON.stringify(payload));

    // Expected fields from PayHero (or our stub harness):
    // { external_reference, payhero_reference, status, amount, phone }
    const externalRef: string | undefined = payload.external_reference ?? payload.reference;
    const payheroRef: string | undefined = payload.payhero_reference ?? payload.transaction_reference;
    const status: string = (payload.status ?? "").toLowerCase();

    if (!externalRef) {
      return new Response(JSON.stringify({ error: "missing external_reference" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const mappedStatus =
      status === "success" || status === "completed" || status === "paid"
        ? "success"
        : status === "failed" || status === "cancelled"
        ? "failed"
        : "pending";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: tx, error: updateErr } = await supabase
      .from("transactions")
      .update({
        payhero_reference: payheroRef ?? null,
        status: mappedStatus,
        raw_payload: payload,
      })
      .eq("external_reference", externalRef)
      .select("id, user_id, plan_id, plans(duration_minutes)")
      .maybeSingle();

    if (updateErr) {
      console.error("update error", updateErr);
      return new Response(JSON.stringify({ error: updateErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!tx) {
      return new Response(JSON.stringify({ error: "transaction not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // On success, create portal session and trigger UniFi authorize.
    if (mappedStatus === "success") {
      const plansRel = (tx as unknown as { plans: { duration_minutes: number } | { duration_minutes: number }[] | null }).plans;
      const planObj = Array.isArray(plansRel) ? plansRel[0] : plansRel;
      const duration = planObj?.duration_minutes ?? 60;
      const expiresAt = new Date(Date.now() + duration * 60 * 1000).toISOString();

      const { data: session } = await supabase
        .from("portal_sessions")
        .insert({
          user_id: tx.user_id,
          transaction_id: tx.id,
          plan_id: tx.plan_id,
          expires_at: expiresAt,
        })
        .select("id")
        .single();

      // Fire-and-log UniFi authorize call (stub).
      const unifiUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/unifi-authorize`;
      fetch(unifiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: session?.id, duration_minutes: duration }),
      }).catch((e) => console.error("unifi-authorize call failed:", e));
    }

    return new Response(JSON.stringify({ ok: true, status: mappedStatus }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown error";
    console.error("webhook error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});