import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

/**
 * GET  /payment-status?reference=WP-...
 * POST /payment-status  { reference }
 *
 * Public — used by the portal to poll payment status before/while the user
 * is unauthenticated. Returns only the fields needed by the UI.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let reference: string | null = null;
  if (req.method === "GET") {
    const url = new URL(req.url);
    reference = url.searchParams.get("reference");
  } else if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    reference = body.reference ?? body.external_reference ?? null;
  } else {
    return json({ error: "method not allowed" }, 405);
  }

  if (!reference) return json({ error: "reference required" }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data, error } = await supabase.rpc("get_payment_status", {
    _external_reference: reference,
  });

  if (error) {
    console.error("payment-status error:", error);
    return json({ error: error.message }, 500);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return json({ status: "not_found" }, 404);

  return json(row);
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}