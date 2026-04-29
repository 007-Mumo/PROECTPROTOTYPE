export type Plan = {
  id: string;
  name: string;
  description: string | null;
  price_kes: number;
  duration_minutes: number;
  download_kbps: number | null;
  upload_kbps: number | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type TransactionStatus = "pending" | "success" | "failed" | "cancelled";

export type Transaction = {
  id: string;
  user_id: string;
  plan_id: string;
  payhero_reference: string | null;
  external_reference: string | null;
  amount_kes: number;
  phone_number: string;
  status: TransactionStatus;
  raw_payload: unknown;
  created_at: string;
  updated_at: string;
};

export type PortalSession = {
  id: string;
  user_id: string;
  transaction_id: string;
  plan_id: string;
  mac_address: string | null;
  ap_mac: string | null;
  authorized_at: string | null;
  expires_at: string;
  is_active: boolean;
};

/* PayHero SDK is loaded via external script. Augment Window. */
declare global {
  interface Window {
    PayHero?: {
      init: (config: PayHeroConfig) => void;
    };
  }
}

export type PayHeroConfig = {
  paymentUrl: string;
  width?: string;
  height?: string;
  containerId: string;
  channelID: number;
  amount: number;
  phone: string;
  name?: string;
  reference: string;
  callbackUrl?: string;
};

export {};