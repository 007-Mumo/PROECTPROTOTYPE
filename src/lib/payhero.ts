const PAYHERO_SDK_URL = "https://applet.payherokenya.com/cdn/v2/applet.js";
let loadPromise: Promise<void> | null = null;

/** Loads the PayHero SDK once. Resolves when window.PayHero is available. */
export function loadPayHero(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  if (window.PayHero) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${PAYHERO_SDK_URL}"]`,
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("PayHero SDK failed to load")));
      return;
    }
    const script = document.createElement("script");
    script.src = PAYHERO_SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadPromise = null;
      reject(new Error("PayHero SDK failed to load"));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}