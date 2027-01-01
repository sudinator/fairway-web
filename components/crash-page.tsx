"use client";
// 212.221: what shows when a screen breaks completely. Until now it was the browser-white "This page couldn't load", with nothing saying it was
// BNN or what to do. app/error.tsx shows it in place of the page; app/global-error.tsx when even the outer layout broke.
import { clearActiveGame } from "@/lib/draft";
import React, { useEffect, useState } from "react";
import { C } from "@/lib/golf";
import { APP_VERSION } from "@/lib/app-version";
import { btn, Wordmark } from "@/components/ui";

/** one-time: Home reads it and doesn't reopen the game, round or edit that broke */
export const STAY_HOME = "bnn_stay_home";
const PUBLIC = /^\/(live|lineup|join|organize)\//;   // opened from a link, maybe by somebody with no account: no Home button

export function CrashPage({ error, path }: { error?: { message?: string; digest?: string } | null; path?: string }) {
  const [where, setWhere] = useState(path ?? "/");
  useEffect(() => { if (path == null) setWhere(window.location.pathname); }, [path]);
  // the app reopens the game, round or edit you were in, which would break the same way again: forget which game (never its scores), so Games opens on its list,
  // and ask the app, once, to open on Home
  const home = () => { clearActiveGame(); try { window.sessionStorage.setItem(STAY_HOME, "1"); } catch { /* still go */ } window.location.assign("/"); };
  const detail = [error?.message, error?.digest].filter(Boolean).join(" · ").slice(0, 200);
  return (
    <div className="live-scroll" data-crash-page role="alert" style={{ background: C.green }}>
      <div style={{ maxWidth: 440, margin: "0 auto", padding: "16px", paddingTop: 56, paddingBottom: 56, display: "flex", flexDirection: "column", gap: 14 }}>
        <Wordmark width={180} />
        <h2 style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, lineHeight: 1.2, margin: 0 }}>This screen stopped working</h2>
        <p style={{ color: C.sage, fontSize: 15, lineHeight: 1.5, margin: 0 }}>{PUBLIC.test(where) ? "Reload the page to try again." : "Reload to try again. Scores you have entered are not affected."}</p>
        <button type="button" style={{ ...btn(true), fontSize: 15, minHeight: 44 }} onClick={() => window.location.reload()}>Reload</button>
        {PUBLIC.test(where) ? null : <button type="button" style={{ ...btn(false), fontSize: 15, minHeight: 44 }} onClick={home}>Go to Home</button>}
        <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.5, overflowWrap: "anywhere" }}>If it keeps happening, send a screenshot of this page to your club admin.<br />Version {APP_VERSION}{detail ? ` · ${detail}` : ""}</div>
      </div>
    </div>
  );
}
