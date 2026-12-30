/** Import FIRST in a test that opens a public page: its token comes from the address and its data from one database call, so both
 * are answered here (globalThis.__live). Everything else on the page is the real code. */
import Module from "node:module";
const m = Module as unknown as { _load: (r: string, ...rest: unknown[]) => unknown }, load = m._load;
m._load = function (request: string, ...rest: unknown[]) {
  if (request === "next/navigation") return { useParams: () => ({ token: "t" }) };
  if (/(^|\/)lib\/supabase$/.test(request)) return { createClient: () => ({ rpc: async (...a: unknown[]) => { const g = globalThis as { __live?: unknown; __rpc?: (...a: unknown[]) => unknown }; return g.__rpc ? g.__rpc(...a) : { data: g.__live, error: null }; } }) };
  return load.call(this, request, ...rest);
};
export {};
