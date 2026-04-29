import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/**
 * POST /payhero-callback
 * Public webhook receiver for PayHero.
 *
 * 1. Logs raw payload into webhook_logs.
 * 2. Looks up the transaction by external_reference.
 * 3. Updates status. On SUCCESS: creates portal_session + calls unifi-authorize.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let payload: Record<string, unknown> = {};
  try {
    payload = await req.json();
  } catch {
    payload = {};
  }
  console.log("PayHero webhook payload:", JSON.stringify(payload));

  // PayHero may wrap fields in `response`. Handle both shapes.
  const r = (payload.response ?? payload) as Record<string, unknown>;
  const externalReference = String(
    r.ExternalReference ?? r.external_reference ?? r.reference ?? payload.external_reference ?? "",
  ) || null;
  const payheroReference = String(
    r.MpesaReceiptNumber ?? r.payhero_reference ?? r.transaction_reference ?? "",
  ) || null;
  const rawStatus = String(r.Status ?? r.status ?? payload.status ?? "").toLowerCase();

  // Always log the webhook (even malformed) for audit.
  await supabase.from("webhook_logs").insert({
    source: "payhero",
    external_reference: externalReference,
    payload,
  });

  if (!externalReference) {
    return json({ ok: false, error: "missing external_reference" }, 400);
  }

  const mappedStatus =
    rawStatus === "success" || rawStatus === "completed" || rawStatus === "paid"
      ? "success"
      : rawStatus === "failed" || rawStatus === "cancelled" || rawStatus === "canceled"
      ? "failed"
      : "pending";

  const { data: tx, error: updateErr } = await supabase
    .from("transactions")
    .update({
      payhero_reference: payheroReference,
      status: mappedStatus,
      raw_payload: payload,
    })
    .eq("external_reference", externalReference)
    .select("id, user_id, plan_id, mac_address, plans(duration_minutes)")
    .maybeSingle();

  if (updateErr) {
    console.error("update tx error:", updateErr);
    return json({ ok: false, error: updateErr.message }, 500);
  }
  if (!tx) {
    console.warn("transaction not found for ref:", externalReference);
    return json({ ok: false, error: "transaction not found" }, 404);
  }

  if (mappedStatus === "success") {
    const plansRel = (tx as unknown as {
      plans: { duration_minutes: number } | { duration_minutes: number }[] | null;
    }).plans;
    const planObj = Array.isArray(plansRel) ? plansRel[0] : plansRel;
    const duration = planObj?.duration_minutes ?? 60;
    const expiresAt = new Date(Date.now() + duration * 60 * 1000).toISOString();

    const { data: session, error: sessErr } = await supabase
      .from("portal_sessions")
      .insert({
        user_id: tx.user_id,
        transaction_id: tx.id,
        plan_id: tx.plan_id,
        mac_address: tx.mac_address,
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (sessErr) {
      console.error("create session error:", sessErr);
    } else {
      // Fire-and-log UniFi authorize
      const unifiUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/unifi-authorize`;
      fetch(unifiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: session?.id,
          duration_minutes: duration,
          mac_address: tx.mac_address,
        }),
      }).catch((e) => console.error("unifi-authorize call failed:", e));
    }
  }

  return json({ ok: true, status: mappedStatus });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}