/** Import FIRST in a test (212.207). The app's Supabase client over a small in-memory database, where any one request can be refused
 *  (an error comes back), dropped (the connection dies), or let through while changing nothing (what a security rule does).
 *  Everything above the client is the real code. */
import Module from "node:module";
type Row = Record<string, any>; type Req = { label: string; kind: "read" | "write" | "rpc"; table: string };
export type Fault = "refused" | "dropped" | "zero";
export const db: { tables: Record<string, Row[]>; rpcs: Record<string, (a: any) => any>; fault: ((r: Req) => Fault | null) | null; log: Req[] } = { tables: {}, rpcs: {}, fault: null, log: [] };
export const reset = () => { db.tables = {}; db.rpcs = {}; db.fault = null; db.log = []; };

/** what the real client answers when the connection dies: it catches the browser's error, so nothing is thrown */
const DEAD = () => ({ data: null, error: { code: "", message: "TypeError: Load failed" }, count: null });
function query(table: string) {
  const f: ((r: Row) => boolean)[] = []; let op: "select" | "insert" | "update" | "delete" | "upsert" = "select", body: any = null, one: "" | "single" | "maybe" = "", back = false, count = false, from = 0, to = Infinity, lim = Infinity;
  const run = async () => {
    const kind = op === "select" ? "read" : "write", req: Req = { label: op === "select" ? table : `${op} ${table}`, kind, table }; db.log.push(req);
    const fault = db.fault?.(req);
    if (fault === "dropped") return DEAD();
    if (fault === "refused") return { data: null, error: { code: "XX000", message: "the server said no" }, count: null };
    const all = (db.tables[table] ||= []), hit = fault === "zero" && op !== "select" ? [] : all.filter((r) => f.every((x) => x(r)));
    if (op === "insert" || op === "upsert") { const rows = (Array.isArray(body) ? body : [body]).map((r, i) => ({ id: `${table}-${all.length + i + 1}`, ...r })); all.push(...rows); return { data: back ? (one ? rows[0] : rows) : null, error: null, count: null }; }
    if (op === "update") hit.forEach((r) => Object.assign(r, body)); if (op === "delete") db.tables[table] = all.filter((r) => !hit.includes(r));
    const rows = hit.slice(from, Math.min(to + 1, from + lim)).map((r) => ({ ...r }));
    if (op !== "select" && !back) return { data: null, error: null, count: count ? hit.length : null };
    if (one) return !rows.length && one === "single" ? { data: null, error: { code: "PGRST116", message: "no rows" }, count: null } : { data: rows[0] ?? null, error: null, count: null };
    return { data: rows, error: null, count: hit.length };
  };
  const q: any = {
    select: () => { if (op !== "select") back = true; return q; },
    insert: (b: any) => { op = "insert"; body = b; return q; }, upsert: (b: any) => { op = "upsert"; body = b; return q; },
    update: (b: any, o?: { count?: string }) => { op = "update"; body = b; count = !!o?.count; return q; }, delete: (o?: { count?: string }) => { op = "delete"; count = !!o?.count; return q; },
    eq: (c: string, v: any) => { f.push((r) => r[c] === v); return q; }, neq: (c: string, v: any) => { f.push((r) => r[c] !== v); return q; }, in: (c: string, v: any[]) => { f.push((r) => v.includes(r[c])); return q; },
    is: (c: string, v: any) => { f.push((r) => (r[c] ?? null) === v); return q; }, gte: (c: string, v: any) => { f.push((r) => r[c] >= v); return q; }, not: () => q, or: () => q, like: () => q, order: () => q,
    range: (a: number, b: number) => { from = a; to = b; return q; }, limit: (n: number) => { lim = n; return q; }, single: () => { one = "single"; return q; }, maybeSingle: () => { one = "maybe"; return q; },
    then: (a: any, b: any) => run().then(a, b), catch: (b: any) => run().catch(b),
  };
  return q;
}
const rpc = (name: string, args: any) => {
  let from = 0, to = Infinity;
  const run = async () => {
    const req: Req = { label: `rpc ${name}`, kind: "rpc", table: name }; db.log.push(req); const fault = db.fault?.(req);
    if (fault === "dropped") return DEAD(); if (fault === "refused") return { data: null, error: { code: "XX000", message: "the server said no" } };
    let d: any; try { d = await db.rpcs[name]?.(args); } catch (e) { return { data: null, error: { code: (e as { code?: string })?.code || "XX000", message: String((e as Error)?.message || e) } }; } return { data: Array.isArray(d) ? d.slice(from, to + 1) : d ?? null, error: null };
  };
  const q: any = { range: (a: number, b: number) => { from = a; to = b; return q; }, maybeSingle: () => q, single: () => q, then: (a: any, b: any) => run().then(a, b), catch: (b: any) => run().catch(b) }; return q;
};
const ch: any = { on: () => ch, subscribe: () => ch, unsubscribe: () => ch };
const client = { from: query, rpc, channel: () => ch, removeChannel: () => {}, storage: { from: () => ({ remove: async () => ({ error: null }) }) }, auth: { getUser: async () => ({ data: { user: { id: "u1", email: "amit@x.com" } } }), getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({ error: null }) } };
const m = Module as unknown as { _load: (r: string, ...rest: unknown[]) => unknown }, load = m._load;
m._load = function (request: string, ...rest: unknown[]) {
  if (/(^|\/)supabase$/.test(request) && !request.startsWith("@supabase")) return { createClient: () => client, getAccessToken: async () => null };
  return load.call(this, request, ...rest);
};
