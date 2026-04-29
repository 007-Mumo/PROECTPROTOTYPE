import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2, Wifi, Clock } from "lucide-react";
import type { Transaction, Plan } from "@/types";

export default function SuccessPage() {
  const { transactionId } = useParams();
  const [tx, setTx] = useState<(Transaction & { plans: Plan | null }) | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!transactionId) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("transactions")
        .select("*, plans(*)")
        .eq("id", transactionId)
        .maybeSingle();
      if (!cancelled) {
        setTx((data as unknown) as (Transaction & { plans: Plan | null }) | null);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [transactionId]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <div className="animate-fade-up">
        <div className="mx-auto mb-6 flex h-20 w-20 animate-pulse-glow items-center justify-center rounded-full bg-gradient-primary">
          <CheckCircle2 className="h-10 w-10 text-primary-foreground" />
        </div>
        <h1 className="font-display text-3xl">You're connected!</h1>
        <p className="mt-3 text-muted-foreground">Your payment was received and your WiFi access is now active.</p>

        {tx?.plans && (
          <div className="glass mt-8 rounded-2xl p-6 text-left shadow-card">
            <div className="flex items-center gap-3">
              <Wifi className="h-5 w-5 text-primary" />
              <span className="font-display text-lg">{tx.plans.name}</span>
            </div>
            <div className="mt-4 space-y-2 text-sm text-muted-foreground">
              <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> {tx.plans.duration_minutes >= 60 ? `${Math.round(tx.plans.duration_minutes / 60)} hours` : `${tx.plans.duration_minutes} min`} of access</div>
              <div>Reference: <span className="font-mono text-xs">{tx.external_reference ?? tx.id.slice(0, 8)}</span></div>
              <div>Status: <span className="text-success">{tx.status}</span></div>
            </div>
          </div>
        )}

        <Button asChild className="mt-8 bg-gradient-primary text-primary-foreground hover:opacity-90">
          <Link to="/plans">Back to plans</Link>
        </Button>
      </div>
    </main>
  );
}