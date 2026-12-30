/** 212.207 (owner, Dec 29: "if a database request fails this must be made known to the user"). The ways to make a request:
 *
 *   must(op) / mustAll([ops])  the data, or a throw — for a load that ends in one catch that keeps the last good copy and says so
 *   write(op, "Couldn't …")    lib/db-write: true, or a toast and false — for something a person asked for
 *   hit(op)                    an update or delete that has to change a row: zero rows comes back as an error (below)
 *   readOr(op, "…", fallback)  a toast and the fallback — a part of a screen that can stand without it
 *   quiet(op, "why")           may fail unseen, and says why: logs, analytics, "last active", telling somebody ELSE
 *
 * Supabase does not throw: it answers { data, error }, so a try/catch around a bare request catches nothing.
 * ci/check_db_errors.cjs fails the build on any request that is none of these and whose error isn't looked at. */
import { notifyError } from "@/components/toast";
import { failureMessage } from "./errors";
import { must, type Op } from "./db-must";
export { must, mustAll, hit, quiet, NO_ROWS, type DbError } from "./db-must";

export async function readOr<T, F>(op: Op<T>, what: string, fallback: F): Promise<NonNullable<T> | F> {
  try { return ((await must(op)) ?? fallback) as NonNullable<T> | F; }
  catch (e) { notifyError(failureMessage(what, e as Error)); return fallback; }
}
