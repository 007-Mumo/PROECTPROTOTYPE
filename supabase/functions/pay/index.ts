import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/**
 * POST /pay
 * Body: { phone_number, amount, mac_address, plan_id?, user_id? }
 *
 * - Normalizes phone to 2547XXXXXXXX
 * - Generates an external_reference
 * - Inserts a PENDING transaction
 * - Calls PayHero STK push
 * - Returns { external_reference, transaction_id }
 *
 * Stub mode: if PAYHERO_AUTH is not configured, the STK call is skipped and
 * the transaction stays PENDING — webhook can still flip it to SUCCESS.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return json({ error: "method not allowed" }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const phoneRaw: string | undefined = body.phone_number;
    const amount: number | undefined = body.amount;
    const macAddress: string | undefined = body.mac_address ?? null;
    const planId: string | undefined = body.plan_id ?? null;
    const userIdInput: string | undefined = body.user_id ?? null;

    if (!phoneRaw || typeof phoneRaw !== "string") {
      return json({ error: "phone_number required" }, 400);
    }
    if (!amount || typeof amount !== "number" || amount <= 0) {
      return json({ error: "amount required (positive number)" }, 400);
    }

    const phone = normalizePhone(phoneRaw);
    if (!phone) return json({ error: "invalid Kenyan phone number" }, 400);

    const externalReference = `WP-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // user_id is optional (anonymous portal payments are allowed).
    const userId = userIdInput ?? null;

    // plan_id is required by schema. If not provided, we can't fulfill
    // — caller should pass it.
    if (!planId) return json({ error: "plan_id required" }, 400);

    const { data: tx, error: insertErr } = await supabase
      .from("transactions")
      .insert({
        user_id: userId,
        plan_id: planId,
        external_reference: externalReference,
        amount_kes: amount,
        phone_number: phone,
        mac_address: macAddress,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertErr || !tx) {
      console.error("insert transaction failed", insertErr);
      return json({ error: insertErr?.message ?? "could not create transaction" }, 500);
    }

    // ---- PayHero STK push ----
    const payheroAuth = Deno.env.get("PAYHERO_AUTH");
    const channelId = Number(Deno.env.get("PAYHERO_CHANNEL_ID") ?? "0");
    const callbackUrl =
      Deno.env.get("PAYHERO_CALLBACK_URL") ??
      `${Deno.env.get("SUPABASE_URL")}/functions/v1/payhero-callback`;

    if (!payheroAuth || !channelId) {
      console.warn("PayHero not configured — running in stub mode.");
      return json({
        ok: true,
        stub: true,
        external_reference: externalReference,
        transaction_id: tx.id,
        message: "Stub mode: configure PAYHERO_AUTH + PAYHERO_CHANNEL_ID to send a real STK push.",
      });
    }

    const stkRes = await fetch("https://backend.payhero.co.ke/api/v2/payments", {
      method: "POST",
      headers: {
        Authorization: `Basic ${payheroAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount,
        phone_number: phone,
        channel_id: channelId,
        provider: "m-pesa",
        external_reference: externalReference,
        customer_name: "WiFi User",
        callback_url: callbackUrl,
      }),
    });

    const stkText = await stkRes.text();
    let stkBody: unknown;
    try { stkBody = JSON.parse(stkText); } catch { stkBody = stkText; }

    if (!stkRes.ok) {
      console.error("PayHero STK failed", stkRes.status, stkBody);
      // mark txn failed
      await supabase
        .from("transactions")
        .update({ status: "failed", raw_payload: { stk_error: stkBody } })
        .eq("id", tx.id);
      return json({ error: "STK push failed", details: stkBody }, 502);
    }

    return json({
      ok: true,
      external_reference: externalReference,
      transaction_id: tx.id,
      payhero: stkBody,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown error";
    console.error("pay error:", msg);
    return json({ error: msg }, 500);
  }
});

function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  // 07XXXXXXXX (10) → 2547XXXXXXXX
  if (/^07\d{8}$/.test(digits)) return "254" + digits.slice(1);
  // 7XXXXXXXX (9)  → 2547XXXXXXXX
  if (/^7\d{8}$/.test(digits)) return "254" + digits;
  // 2547XXXXXXXX (12) → as-is
  if (/^2547\d{8}$/.test(digits)) return digits;
  return null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}