"use client";
/** 212.207 (owner, Dec 29–30; mockup screens 14 and 15): the result is saved, but its players weren't told. */
import React from "react";
import { C } from "@/lib/golf";
import { btn } from "@/components/ui";
import { useUnsent, type AnnounceKind } from "@/lib/announce";

export function UnsentNotice({ kind, id }: { kind: AnnounceKind; id: string | null | undefined }) {
  const { unsent, busy, send } = useUnsent(kind, id);
  const [tried, setTried] = React.useState(false);
  if (!unsent || (busy && !tried)) return null;   // the first try is still under way
  return <div role="status" data-unsent={kind} style={{ background: C.noticeBg, color: C.ink, border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px", margin: "12px 0", fontSize: 14, lineHeight: 1.5 }}>
    <b>{kind === "game" ? "Game saved. Results announcement couldn’t be sent." : "The Ryder Cup is final, but its players weren’t told."}</b><br />
    {kind === "game" ? "The scores are safe. The players may not have been told yet." : "The result is saved."}
    <button type="button" data-send-again disabled={busy} onClick={() => { setTried(true); void send(); }} style={{ ...btn(true), width: "100%", minHeight: 44, marginTop: 10, opacity: busy ? .6 : 1 }}>{busy ? "Sending…" : "Send again"}</button>
    {tried && !busy ? <div style={{ fontSize: 13, marginTop: 6 }}>Still couldn’t send it. Check your connection and try again.</div> : null}
  </div>;
}
