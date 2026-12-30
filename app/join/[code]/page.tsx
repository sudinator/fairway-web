"use client";

import { hit, quiet } from "@/lib/db-read";
import { signInWithGoogle } from "@/lib/google-sign-in";
import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { C } from "@/lib/golf";
import { btn, Wordmark } from "@/components/ui";
import { Shell } from "@/components/auth";
import { describeError } from "@/lib/errors";

export const dynamic = "force-dynamic";

const supabase = createClient();

type JoinState = "loading" | "login" | "joining" | "success" | "error";

export default function JoinGroupPage() {
  // Next 16: the params prop is async; the client useParams() hook returns it synchronously.
  const params = useParams();
  const router = useRouter();
  const code = useMemo(() => String((params as any)?.code || "").replace(/\D/g, "").slice(0, 6), [params]);
  const [state, setState] = useState<JoinState>("loading");
  const [message, setMessage] = useState("Checking your invite…");

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!/^\d{6}$/.test(code)) {
        setState("error");
        setMessage("This invite link is not valid. Ask the club admin for a new invite link.");
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        if (!cancelled) {
          setState("login");
          setMessage("Sign in with Google to join this club. Already use Birdie Num Num? Sign in with the same Google account you use there.");
        }
        return;
      }

      if (cancelled) return;
      setState("joining");
      setMessage("Joining your club…");

      // 208.0: one entry point for every sign-in with an invite. Existing members join as before; a NEW
      // account goes through the duplicate check — if it's held, the home screen shows "Is this you?" or
      // "Waiting for approval".
      const acct = await supabase.rpc("begin_account", { p_invite_code: code });
      const st = (acct.data as any)?.state as string | undefined;
      if (st === "possible_duplicate" || st === "pending") { window.location.replace("/"); return; }
      if (st === "blocked") {
        if (!cancelled) { setState("error"); setMessage("This Google account can't be used with Birdie Num Num. Sign in with the Google account you normally use."); }
        return;
      }
      const groupId = ((acct.data as any)?.group_id as string | null) ?? null;
      const redeemErr = acct.error;
      if (!groupId) {
        if (!cancelled) {
          setState("error");
          setMessage(
            redeemErr
              ? describeError("redeem this invite", redeemErr)
              : "This invite code could not be redeemed — it may be expired or already used. Ask the club admin for a new link.",
          );
        }
        return;
      }

      const { error: upErr } = await hit(supabase.from("profiles")
        .update({ active_group_id: groupId, deactivated: false }, { count: "exact" })
        .eq("id", data.session.user.id));
      if (upErr && !cancelled) {
        // The membership was created by the RPC; only setting the active group failed.
        setState("error");
        setMessage(describeError("set this as your active club", upErr) + " You're in the club — open the app and switch to it from the club selector.");
        return;
      }
        await quiet(supabase.from("activity_log").insert({
          actor_id: data.session.user.id, actor_name: data.session.user.email || "A player",
          action: "member_added", group_id: groupId, summary: `Joined a club via invite link`,
        }), "the activity log; they are in the club");
      if (!cancelled) {
        // If the invite carried a tee-time destination (?tt=<id>), drop them straight
        // onto it to RSVP now that they're in the group; otherwise open the app home.
        const tt = (() => { try { return new URLSearchParams(window.location.search).get("tt"); } catch { return null; } })();
        const dest = tt ? `/?tt=${encodeURIComponent(tt)}` : "/";
        setState("success");
        setMessage(tt ? "You're in — opening the tee time to RSVP…" : "You joined the club. Opening Birdie Num Num…");
        setTimeout(() => router.push(dest), 1200);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [code, router]);

  const signIn = async () => {
    const tt = (() => { try { return new URLSearchParams(window.location.search).get("tt"); } catch { return null; } })();
    const next = `/join/${code}${tt ? `?tt=${encodeURIComponent(tt)}` : ""}`;
    await signInWithGoogle({ next, chooseAccount: true });
  };

  return (
    <Shell>
      <div style={{ maxWidth: 440, margin: "80px auto", padding: 24, textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center" }}><Wordmark width={300} /></div>
        <div style={{ background: C.greenLight, borderRadius: 14, padding: 28, marginTop: 30 }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: 3, fontWeight: 800 }}>CLUB INVITE</div>
          <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 800, marginTop: 10 }}>
            Invite code {code || "------"}
          </div>
          <div style={{ color: state === "error" ? C.overRedDark : C.sage, fontSize: 14, marginTop: 14, lineHeight: 1.5 }}>
            {message}
          </div>
          {state === "login" && (
            <button onClick={signIn} style={{ ...btn(true), width: "100%", marginTop: 20, padding: "14px" }}>
              Continue with Google
            </button>
          )}
          {state === "success" && (
            <button onClick={() => router.push("/")} style={{ ...btn(true), width: "100%", marginTop: 20 }}>
              Open app now
            </button>
          )}
          {state === "error" && (
            <button onClick={() => router.push("/")} style={{ ...btn(false), width: "100%", marginTop: 20 }}>
              Back to app
            </button>
          )}
        </div>
      </div>
    </Shell>
  );
}
