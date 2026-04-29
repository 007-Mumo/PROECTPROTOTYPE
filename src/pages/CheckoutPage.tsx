import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { usePlan } from "@/hooks/usePlan";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { loadPayHero } from "@/lib/payhero";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Loader2, Wifi, ShieldCheck, Clock, Zap } from "lucide-react";
import { toast } from "sonner";

const PAYHERO_CHANNEL_ID = Number(import.meta.env.VITE_PAYHERO_CHANNEL_ID ?? 0);
const PAYHERO_PAYMENT_URL = (import.meta.env.VITE_PAYHERO_PAYMENT_URL as string | undefined) ?? "";

export default function CheckoutPage() {
  const { planId } = useParams();
  const { plan, loading } = usePlan(planId ?? null);
  const { user } = useAuth();
  const navigate = useNavigate();

  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadPayHero()
      .then(() => setSdkReady(true))
      .catch(() => {
        // Stub mode — SDK not configured. Page still works for testing.
        setSdkReady(false);
      });
  }, []);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan || !user) return;
    if (!/^(?:\+?254|0)?7\d{8}$/.test(phone.replace(/\s/g, ""))) {
      return toast.error("Enter a valid Kenyan phone number (07xx xxx xxx)");
    }
    setSubmitting(true);

    // 1. Create pending transaction owned by current user
    const reference = `WP-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const { data: tx, error } = await supabase
      .from("transactions")
      .insert({
        user_id: user.id,
        plan_id: plan.id,
        external_reference: reference,
        amount_kes: plan.price_kes,
        phone_number: phone,
        status: "pending",
      })
      .select("id")
      .single();

    if (error || !tx) {
      setSubmitting(false);
      return toast.error(error?.message ?? "Could not create transaction");
    }

    // 2. Hand off to PayHero SDK if configured, otherwise simulate (stub).
    if (sdkReady && window.PayHero && PAYHERO_CHANNEL_ID && PAYHERO_PAYMENT_URL && containerRef.current) {
      try {
        window.PayHero.init({
          paymentUrl: PAYHERO_PAYMENT_URL,
          containerId: containerRef.current.id,
          channelID: PAYHERO_CHANNEL_ID,
          amount: Number(plan.price_kes),
          phone,
          name: user.email ?? "WiFi Portal Customer",
          reference,
          width: "100%",
          height: "520",
        });
        setSubmitting(false);
        toast.success("Check your phone for the M-Pesa prompt");
      } catch (err) {
        setSubmitting(false);
        toast.error("Failed to start payment");
      }
    } else {
      // Stub: simulate webhook in dev. Webhook function will mark success in real flow.
      toast.success("Payment initiated (stub mode)");
      setTimeout(() => {
        setSubmitting(false);
        navigate(`/success/${tx.id}`);
      }, 1200);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <Skeleton className="h-96 rounded-2xl bg-secondary/40" />
      </main>
    );
  }

  if (!plan) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-2xl">Plan not found</h1>
        <p className="mt-2 text-muted-foreground">It may have been removed.</p>
        <Button asChild className="mt-6"><Link to="/plans">Back to plans</Link></Button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <Link to="/plans" className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to plans
      </Link>

      <div className="grid gap-6 md:grid-cols-[1fr_360px]">
        {/* Form */}
        <div className="glass animate-fade-up rounded-2xl p-6 shadow-card">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
              <Wifi className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-display text-2xl">Checkout</h1>
              <p className="text-sm text-muted-foreground">Pay with M-Pesa STK push</p>
            </div>
          </div>

          <form onSubmit={handlePay} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="phone">M-Pesa phone number</Label>
              <Input
                id="phone"
                inputMode="tel"
                placeholder="07xx xxx xxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="bg-background/40 text-lg"
              />
              <p className="text-xs text-muted-foreground">You'll receive a payment prompt on this number.</p>
            </div>

            <Button type="submit" disabled={submitting} className="h-12 w-full bg-gradient-primary text-base text-primary-foreground hover:opacity-90 hover:shadow-glow">
              {submitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...</>
              ) : (
                <>Pay KSh {Number(plan.price_kes).toFixed(0)}</>
              )}
            </Button>

            {/* PayHero embed mount */}
            <div id="payhero-container" ref={containerRef} className="empty:hidden" />

            <div className="flex items-start gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-success" />
              <span>Payments are processed securely by PayHero. We never store your M-Pesa PIN.</span>
            </div>
          </form>
        </div>

        {/* Order summary */}
        <aside className="glass animate-fade-up rounded-2xl p-6 shadow-card">
          <h2 className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">Order summary</h2>
          <p className="font-display text-xl">{plan.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>

          <ul className="mt-5 space-y-3 border-t border-border pt-5 text-sm">
            <li className="flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> {plan.duration_minutes >= 60 ? `${Math.round(plan.duration_minutes / 60)} hours` : `${plan.duration_minutes} min`}</li>
            {plan.download_kbps && <li className="flex items-center gap-2"><Zap className="h-4 w-4 text-primary" /> {(plan.download_kbps / 1000).toFixed(0)} Mbps</li>}
          </ul>

          <div className="mt-6 flex items-baseline justify-between border-t border-border pt-4">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="font-display text-2xl">KSh {Number(plan.price_kes).toFixed(0)}</span>
          </div>
        </aside>
      </div>
    </main>
  );
}