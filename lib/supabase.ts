"use client";

import { deviceIdentity } from "./device-identity";
import { isScoreSave, isCorrecting, nextSaveNumber, SAVE_WAIT_MS } from "./save-numbers";
import { scoringDeviceToken, markScoringDeviceRevoked } from "./scoring-device";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The browser Supabase client, constructed LAZILY on first use.
 *
 * Thirty-odd modules do `const supabase = createClient()` at module scope. Building eagerly meant
 * merely IMPORTING one of them called createBrowserClient, which throws when the env vars are
 * absent — so `next build` could not prerender a page that never actually talks to Supabase at
 * build time. That made the production build depend on live credentials being present, and any
 * job that does not receive them fails: Dependabot pull requests, for instance, are deliberately
 * denied Actions secrets, so every one of them failed with "Your project's URL and API key are
 * required" during static generation of "/".
 *
 * Deferring construction to the first property access changes nothing at runtime — every real use
 * happens in an effect or a handler, in the browser, where the values are present — but module
 * import no longer needs them. A missing value still throws, just at the point of use, where the
 * message is about the actual call rather than about a page being prerendered.
 */
export function createClient() {
  // 212.115: name the client type directly — with @supabase/ssr 0.12 ReturnType<typeof createBrowserClient> collapses to any
  type Client = SupabaseClient;
  let real: Client | null = null;
  const client = (): Client =>
    (real ??= createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { global: { fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        const token = scoringDeviceToken();
        if (token) headers.set("x-bnn-scoring-device", token);
        // 212.135: which phone or computer made the request, for the activity log (server-side logging reads these)
        const device = deviceIdentity();
        if (device.id) headers.set("x-bnn-device-id", device.id);
        if (device.name) headers.set("x-bnn-device-name", device.name);
        // 212.209: a score's save carries its number, so an older one arriving late changes nothing (0268); and one that isn't
        // answered stops holding up the scores behind it. The entry is still on the phone and is sent again.
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        let signal = init?.signal, timer: ReturnType<typeof setTimeout> | undefined;
        if (token && isScoreSave(url)) {
          headers.set("x-bnn-save-seq", String(nextSaveNumber()));
          if (isCorrecting()) headers.set("x-bnn-correcting", "1");
          if (!signal) { const stop = new AbortController(); signal = stop.signal; timer = setTimeout(() => stop.abort(), SAVE_WAIT_MS); }
        }
        let response: Response;
        try { response = await fetch(input, { ...init, headers, signal }); } finally { if (timer) clearTimeout(timer); }
        if (!response.ok) {
          try {
            const failure = await response.clone().json();
            if (failure?.message?.includes("Scoring is active on another device")) markScoringDeviceRevoked();
          } catch { /* Preserve the original HTTP response. */ }
        }
        return response;
      } } },
    ));
  return new Proxy({} as Client, {
    get(_target, prop, receiver) {
      const c = client();
      const value = Reflect.get(c as object, prop, receiver);
      return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(c) : value;
    },
    has(_target, prop) {
      return prop in (client() as object);
    },
  });
}
