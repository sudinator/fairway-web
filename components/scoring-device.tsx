"use client";
import { notifyError } from "@/components/toast";
import { askConfirm } from "@/components/confirm";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase";
import { C } from "@/lib/golf";
import { btn } from "@/components/ui";
import { checkScoringDevice, downloadScoringRecovery, scoringDeviceState, scoringDeviceError, scoringDeviceHolder, holderPhrase, lastSeenPhrase, subscribeScoringDevice, describeThisDevice, installCode } from "@/lib/scoring-device";
const client = createClient();
export function useScoringDevice() {
  return useSyncExternalStore(subscribeScoringDevice, scoringDeviceState, () => "checking" as const);
}
export function usePrimaryScoringDevice(userId: string) {
  const state = useScoringDevice();
  useEffect(() => {
    const check = () => { void checkScoringDevice(client, userId); };
    check();
    const visible = () => { if (document.visibilityState === "visible") check(); };
    window.addEventListener("online", check); window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", visible);
    const timer = window.setInterval(check, 20000);
    return () => { window.clearInterval(timer); window.removeEventListener("online", check); window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", visible); };
  }, [userId]);
  return state;
}
export function ScoringDeviceNotice({ userId }: { userId: string }) {
  const state = useScoringDevice();
  const error = useSyncExternalStore(subscribeScoringDevice, scoringDeviceError, () => "");
  const holder = useSyncExternalStore(subscribeScoringDevice, scoringDeviceHolder, () => null);   // 212.176: which device, last seen
  if (state === "primary" && !error) return null;
  const seen = lastSeenPhrase(holder);
  return <div style={{ background: C.greenLight, color: C.cream, padding: 12, borderRadius: 12, marginBottom: 12, fontSize: 13, lineHeight: 1.5 }}>
    {error && <div style={{ color: C.gold, marginBottom: 6 }}>{error}</div>}
    {state === "primary" ? "This is your primary scoring device. Local scores remain saved while the connection recovers." : state === "checking" ? "Checking your primary scoring device. You can view scores while we connect." : <>Scoring is active on <b data-scoring-holder style={{ color: C.gold }}>{holderPhrase(holder)}</b>{seen ? `, ${seen}` : ""}. You can view here, or make this device primary to take over personal rounds and games.</>}
    {state === "viewer" && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
      <button style={btn(true)} onClick={async () => {
        if (navigator.onLine === false) { notifyError("Connect to the internet to change your primary device."); return; }
        if ((await askConfirm("Make this device primary? Your other device will stop syncing scores. Any unsynced scores remain saved there. This device will start from the latest server scores; its older local scores will be archived for download."))) void checkScoringDevice(client, userId, true);
      }}>Make this device primary</button>
      <button style={btn(false)} onClick={downloadScoringRecovery}>Download saved scores</button>
    </div>}
  </div>;
}

/** 212.176 (owner): Profile's "This device" card — what this installation calls itself and its code, and whether it is the
 *  primary scoring device, so a member can match the code the other device's banner names. */
export function ThisDeviceCard() {
  const state = useScoringDevice();
  const holder = useSyncExternalStore(subscribeScoringDevice, scoringDeviceHolder, () => null);
  const [me, setMe] = useState<{ desc: string; code: string } | null>(null);
  useEffect(() => { setMe({ desc: describeThisDevice(), code: installCode() }); }, []);
  if (!me) return null;
  return (
    <div data-this-device style={{ background: C.greenLight, borderRadius: 14, padding: 18, marginTop: 14 }}>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 2.4, fontWeight: 800 }}>THIS DEVICE</div>
      <div style={{ color: C.cream, fontSize: 15, fontWeight: 800, marginTop: 6 }}>{me.desc}{me.code ? <> · code <span data-install-code style={{ color: C.gold, fontFamily: "Georgia, serif", letterSpacing: 1.2 }}>{me.code}</span></> : null}</div>
      <div style={{ color: C.sage, fontSize: 13, marginTop: 4, lineHeight: 1.5 }}>
        {state === "primary" ? "This is your primary scoring device." : state === "viewer" ? <>Viewing only — scoring is on {holderPhrase(holder)}{lastSeenPhrase(holder) ? ` (${lastSeenPhrase(holder)})` : ""}.</> : "Checking which device is scoring…"}
        {" "}The code is this installation&apos;s — the banner on another device names it, so you can tell two phones apart.
      </div>
    </div>
  );
}
