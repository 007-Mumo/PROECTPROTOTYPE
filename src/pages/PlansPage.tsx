import { useNavigate } from "react-router-dom";
import { usePlans } from "@/hooks/usePlans";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Wifi, Zap, Clock, ArrowRight, LogOut, Check } from "lucide-react";
import type { Plan } from "@/types";

function formatDuration(min: number) {
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.round(min / 60)} hr`;
  return `${Math.round(min / 1440)} day${min >= 2880 ? "s" : ""}`;
}

export default function PlansPage() {
  const { plans, loading, error } = usePlans();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <main className="min-h-screen px-4 py-8 sm:py-12">
      <header className="mx-auto mb-12 flex max-w-6xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
            <Wifi className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-display text-lg">WiFi Portal</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-muted-foreground sm:inline">{user?.email}</span>
          <Button variant="ghost" size="sm" onClick={signOut} className="text-muted-foreground hover:text-foreground">
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl">
        <div className="mb-12 max-w-2xl animate-fade-up">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-secondary/40 px-3 py-1 text-xs">
            <span className="h-2 w-2 animate-pulse rounded-full bg-success" />
            <span className="text-muted-foreground">Network online · Pay with M-Pesa</span>
          </div>
          <h1 className="text-4xl font-display sm:text-5xl">Pick a plan. <span className="text-gradient">Get online in seconds.</span></h1>
          <p className="mt-4 text-base text-muted-foreground">Fast, secure WiFi powered by UniFi. Pay once, connect instantly — no recurring charges.</p>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-72 rounded-2xl bg-secondary/40" />
              ))
            : plans?.map((plan, i) => (
                <PlanCard key={plan.id} plan={plan} highlighted={i === 1} onSelect={() => navigate(`/checkout/${plan.id}`)} />
              ))}
        </div>
      </section>

      <footer className="mx-auto mt-16 max-w-6xl text-center text-xs text-muted-foreground">
        Secure payments · UniFi-powered · Need help? Ask the staff.
      </footer>
    </main>
  );
}

function PlanCard({ plan, highlighted, onSelect }: { plan: Plan; highlighted?: boolean; onSelect: () => void }) {
  return (
    <div
      className={`group relative animate-fade-up rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 ${
        highlighted
          ? "border-primary/40 bg-gradient-card shadow-glow"
          : "border-border bg-gradient-card shadow-card hover:border-primary/30"
      }`}
    >
      {highlighted && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-primary px-3 py-1 text-xs font-medium text-primary-foreground">
          Most popular
        </div>
      )}
      <h3 className="font-display text-xl">{plan.name}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>

      <div className="mt-5 flex items-baseline gap-1">
        <span className="text-4xl font-display">KSh {Number(plan.price_kes).toFixed(0)}</span>
      </div>

      <ul className="mt-6 space-y-2.5 text-sm">
        <li className="flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> {formatDuration(plan.duration_minutes)} access</li>
        {plan.download_kbps && (
          <li className="flex items-center gap-2"><Zap className="h-4 w-4 text-primary" /> {(plan.download_kbps / 1000).toFixed(0)} Mbps download</li>
        )}
        <li className="flex items-center gap-2"><Check className="h-4 w-4 text-primary" /> Instant activation</li>
      </ul>

      <Button onClick={onSelect} className="mt-6 w-full bg-gradient-primary text-primary-foreground hover:opacity-90 group-hover:shadow-glow">
        Choose plan <ArrowRight className="ml-2 h-4 w-4" />
      </Button>
    </div>
  );
}