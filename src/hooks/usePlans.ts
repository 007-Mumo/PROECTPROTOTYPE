import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Plan } from "@/types";

export function usePlans() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("plans")
        .select("id,name,description,price_kes,duration_minutes,download_kbps,upload_kbps,is_active,sort_order,created_at,updated_at")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (cancelled) return;
      if (error) setError(error.message);
      else setPlans(data as Plan[]);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { plans, loading, error };
}