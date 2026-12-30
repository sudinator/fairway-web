"use client";
// The live line-up page (201.0). Opened from a chat link, no login. Reads get_live_lineup(token)
// through the anon client, computes playing handicaps and strokes with lib/lineup.ts — the same
// arithmetic as the scorecard — and refreshes itself every 25 seconds and on return to the tab,
// so a pairing the organizer swaps at 7:40 is on the chat link at 7:41. Once the game is ended the
// read returns {ended:true} and this page says so instead of showing a stale line-up.
import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ConnectionNotice, usePublicFeed } from "@/lib/public-feed";
import { LiveLineupView, detectLineupPlatform, type LineupPlatform } from "@/components/lineup-view";

type Payload = any;

export default function LiveLineupPage() {
  const params = useParams<{ token: string }>();
  const token = String(params?.token || "");
  const feed = usePublicFeed<Payload>("get_live_lineup", token);   // 212.206: the last good line-up stays when a refresh fails
  const [platform, setPlatform] = useState<LineupPlatform>("other");
  useEffect(() => { setPlatform(detectLineupPlatform()); }, []);

  const data = feed.state === "missing" ? null : feed.data ?? undefined;
  const notice = data?.ended ? null : <ConnectionNotice feed={feed} what="This line-up is" />;
  return <LiveLineupView data={data} err={null} platform={platform} notice={notice} connecting={feed.state === "error"} />;
}
