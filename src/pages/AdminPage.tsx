import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Wifi, ArrowLeft, Users, Receipt, TrendingUp } from "lucide-react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
} from "recharts";

type Tx = {
  id: string;
  phone_number: string;
  amount_kes: number;
  status: "pending" | "success" | "failed" | "cancelled";
  created_at: string;
  plan_id: string;
};
type Plan = { id: string; name: string; price_kes: number };

const COLORS = [
  "hsl(244 75% 59%)",
  "hsl(258 85% 65%)",
  "hsl(190 80% 55%)",
  "hsl(152 70% 50%)",
  "hsl(35 90% 60%)",
  "hsl(330 75% 60%)",
];

function fmtKES(n: number) {
  return `KSh ${Number(n || 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;
}

export default function AdminPage() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [{ data: txData, error: txErr }, { data: planData, error: planErr }] = await Promise.all([
        supabase
          .from("transactions")
          .select("id, phone_number, amount_kes, status, created_at, plan_id")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase.from("plans").select("id, name, price_kes"),
      ]);
      if (txErr || planErr) {
        setError(txErr?.message ?? planErr?.message ?? "Failed to load");
      } else {
        setTxs((txData ?? []) as Tx[]);
        setPlans((planData ?? []) as Plan[]);
      }
      setLoading(false);
    })();
  }, []);

  const planMap = useMemo(() => {
    const m = new Map<string, Plan>();
    plans.forEach((p) => m.set(p.id, p));
    return m;
  }, [plans]);

  const successful = useMemo(() => txs.filter((t) => t.status === "success"), [txs]);

  const totalUsers = useMemo(
    () => new Set(txs.map((t) => t.phone_number)).size,
    [txs],
  );
  const totalTx = txs.length;
  const totalRevenue = successful.reduce((sum, t) => sum + Number(t.amount_kes || 0), 0);

  const revenuePerPlan = useMemo(() => {
    const map = new Map<string, { name: string; total: number; count: number }>();
    successful.forEach((t) => {
      const plan = planMap.get(t.plan_id);
      const name = plan?.name ?? "Unknown plan";
      const cur = map.get(name) ?? { name, total: 0, count: 0 };
      cur.total += Number(t.amount_kes || 0);
      cur.count += 1;
      map.set(name, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [successful, planMap]);

  const pieData = revenuePerPlan.map((r) => ({ name: r.name, value: r.total }));

  return (
    <main className="min-h-screen px-4 py-8 sm:py-12">
      <header className="mx-auto mb-10 flex max-w-6xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
            <Wifi className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <span className="font-display text-lg">Admin Dashboard</span>
            <p className="text-xs text-muted-foreground">WiFi Portal · Operations</p>
          </div>
        </div>
        <Link to="/plans">
          <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to portal
          </Button>
        </Link>
      </header>

      <section className="mx-auto max-w-6xl space-y-8">
        {error && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* Metric cards */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label="Total users"
            value={loading ? null : String(totalUsers)}
            hint="Distinct phone numbers"
            icon={<Users className="h-5 w-5 text-primary" />}
          />
          <MetricCard
            label="Total transactions"
            value={loading ? null : String(totalTx)}
            hint={`${successful.length} successful`}
            icon={<Receipt className="h-5 w-5 text-primary" />}
          />
          <MetricCard
            label="Total revenue"
            value={loading ? null : fmtKES(totalRevenue)}
            hint="Successful payments only"
            icon={<TrendingUp className="h-5 w-5 text-primary" />}
          />
        </div>

        {/* Charts row */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
            <h2 className="font-display text-lg">Revenue per plan</h2>
            <p className="mb-4 text-xs text-muted-foreground">Successful payments grouped by plan</p>
            {loading ? (
              <Skeleton className="h-56 rounded-xl bg-secondary/40" />
            ) : revenuePerPlan.length === 0 ? (
              <EmptyState text="No successful payments yet." />
            ) : (
              <div className="space-y-3">
                {revenuePerPlan.map((r, i) => {
                  const pct = totalRevenue ? (r.total / totalRevenue) * 100 : 0;
                  return (
                    <div key={r.name}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                          {r.name}
                          <span className="text-xs text-muted-foreground">· {r.count} tx</span>
                        </span>
                        <span className="font-medium">{fmtKES(r.total)}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/60">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, background: COLORS[i % COLORS.length] }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
            <h2 className="font-display text-lg">Plan contribution</h2>
            <p className="mb-4 text-xs text-muted-foreground">% of total revenue per plan</p>
            {loading ? (
              <Skeleton className="h-64 rounded-xl bg-secondary/40" />
            ) : pieData.length === 0 ? (
              <EmptyState text="No data to chart yet." />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={90}
                      paddingAngle={2}
                      stroke="hsl(235 40% 10%)"
                    >
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "hsl(235 40% 10%)",
                        border: "1px solid hsl(235 30% 18%)",
                        borderRadius: 12,
                        color: "hsl(220 30% 96%)",
                      }}
                      formatter={(v: number) => fmtKES(v)}
                    />
                    <Legend wrapperStyle={{ color: "hsl(220 15% 65%)", fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Recent transactions */}
        <div className="rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg">Recent transactions</h2>
              <p className="text-xs text-muted-foreground">Latest 25 entries</p>
            </div>
          </div>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 rounded-md bg-secondary/40" />
              ))}
            </div>
          ) : txs.length === 0 ? (
            <EmptyState text="No transactions yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Phone</th>
                    <th className="py-2 pr-4 font-medium">Plan</th>
                    <th className="py-2 pr-4 font-medium">Amount</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {txs.slice(0, 25).map((t) => (
                    <tr key={t.id} className="border-b border-border/50 last:border-0">
                      <td className="py-3 pr-4 font-mono text-xs">{t.phone_number}</td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {planMap.get(t.plan_id)?.name ?? "—"}
                      </td>
                      <td className="py-3 pr-4">{fmtKES(Number(t.amount_kes))}</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {new Date(t.created_at).toLocaleString("en-KE", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <footer className="mx-auto mt-16 max-w-6xl text-center text-xs text-muted-foreground">
        
      </footer>
    </main>
  );
}

function MetricCard({
  label, value, hint, icon,
}: { label: string; value: string | null; hint?: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/40">{icon}</div>
      </div>
      <div className="mt-3 text-3xl font-display">
        {value === null ? <Skeleton className="h-9 w-32 bg-secondary/40" /> : value}
      </div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function StatusBadge({ status }: { status: Tx["status"] }) {
  const styles: Record<Tx["status"], string> = {
    success: "bg-success/15 text-success border-success/30",
    pending: "bg-primary/15 text-primary border-primary/30",
    failed: "bg-destructive/15 text-destructive border-destructive/30",
    cancelled: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs capitalize ${styles[status]}`}>
      {status}
    </span>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
      {text}
    </div>
  );
}
