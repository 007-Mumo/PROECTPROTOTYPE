import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Plan } from "@/types";

export function usePlan(id: string | null) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setPlan(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data, error } = await supabase
        .from("plans")
        .select("id,name,description,price_kes,duration_minutes,download_kbps,upload_kbps,is_active,sort_order,created_at,updated_at")
        .eq("id", id)
        .maybeSingle();
      if (cancelled) return;
      if (error) setError(error.message);
      else setPlan((data as Plan | null) ?? null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return { plan, loading, error };
}