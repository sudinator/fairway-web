/** 212.207: the half of lib/db-read that shows nothing on a screen — for the server too. See lib/db-read for when to use which. */
export type DbError = { message: string; code?: string };
type Answer<T> = { data: T; error: DbError | null };
type Op<T> = PromiseLike<{ data: T; error: unknown }>;

const asError = (e: unknown): Error => {
  const x = e as { message?: string; code?: string } | null;
  return Object.assign(new Error(x?.message || "no connection"), x?.code ? { code: x.code } : {});
};

export async function must<T>(op: Op<T>): Promise<NonNullable<T> | Extract<T, null>> {
  const { data, error } = await op;
  if (error) throw asError(error);
  return data as NonNullable<T> | Extract<T, null>;
}
export async function mustAll<T extends readonly Op<unknown>[]>(ops: readonly [...T]): Promise<{ [K in keyof T]: T[K] extends Op<infer D> ? D : never }> {
  return (await Promise.all(ops.map((o) => must(o)))) as never;
}

/** What a refusal by the security rules looks like: no error, just nothing changed. */
export const NO_ROWS: DbError = { code: "PGRST116", message: "nothing was changed" };
/** Pass { count: "exact" } to update() / delete(). Zero rows becomes an error; an unknown count is left alone. */
export async function hit<R extends { error: unknown; count?: number | null }>(op: PromiseLike<R>): Promise<R> {
  const r = await op;
  return !r.error && r.count === 0 ? { ...r, error: NO_ROWS } as R : r;
}

export async function quiet<T>(op: PromiseLike<T>, why: string): Promise<T | null> {
  try { const r = await op; const e = (r as { error?: unknown } | null)?.error; if (e) console.warn(`[quiet: ${why}]`, e); return r; }
  catch (e) { console.warn(`[quiet: ${why}]`, e); return null; }
}
export type { Answer, Op };
