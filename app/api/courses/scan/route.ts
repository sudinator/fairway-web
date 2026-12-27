import { NextResponse } from "next/server";
import { createRouteClient } from "@/lib/supabase-route";
import { pickGeminiModels } from "@/lib/gemini-models";
import { parseScan, SCAN_PROMPT } from "@/lib/scorecard-scan";

// app/api/courses/scan — 212.180 (owner, Dec 26): read a scorecard (photos or a PDF) into the ScanResult contract
// (lib/scorecard-scan) with Gemini. Runs on the server so the key stays secret. Same cost protection as the round
// analysis (0123): the authenticated caller is counted in bump_ai_usage ('scorecard', 2 a day per member, a global
// cap), and the free-tier / no-billing key is the backstop. Images are read once and never stored.
//
// Body: { "files": [{ "mime": "image/jpeg" | "image/png" | "image/webp" | "application/pdf", "data": "<base64>" }] }
// The client downsizes photos before sending; the function body limit is the cap (4 MB here, under Vercel's 4.5).
const USER_DAILY_LIMIT = parseInt(process.env.GEMINI_SCAN_USER_DAILY_LIMIT || "2", 10);
const GLOBAL_DAILY_LIMIT = parseInt(process.env.GEMINI_SCAN_DAILY_LIMIT || "100", 10);
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_FILES = 4;
const MIMES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const GEMINI_TIMEOUT_MS = 40000;
export const maxDuration = 60;   // seconds — one model attempt plus a retry on quota

export async function POST(request: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ error: "Scorecard reading isn't set up on this server yet." }, { status: 503 });

  const supabase = await createRouteClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in to scan a scorecard." }, { status: 401 });

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Those photos are too large — the app should have shrunk them; try again." }, { status: 413 });
  let body: { files?: unknown };
  try { body = JSON.parse(raw || "{}"); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const files = Array.isArray(body.files) ? body.files.slice(0, MAX_FILES) : [];
  const parts: { inlineData: { mimeType: string; data: string } }[] = [];
  for (const f of files) {
    const x = (f && typeof f === "object" ? f : {}) as { mime?: unknown; data?: unknown };
    if (typeof x.mime !== "string" || !MIMES.has(x.mime) || typeof x.data !== "string" || !x.data || /[^A-Za-z0-9+/=]/.test(x.data)) continue;
    parts.push({ inlineData: { mimeType: x.mime, data: x.data } });
  }
  if (!parts.length) return NextResponse.json({ error: "Add a photo or PDF of the scorecard." }, { status: 400 });

  const { data: gate, error: gateErr } = await supabase.rpc("bump_ai_usage", { p_op: "scorecard", p_user_limit: USER_DAILY_LIMIT, p_global_limit: GLOBAL_DAILY_LIMIT });
  if (gateErr) return NextResponse.json({ error: "Couldn't verify your usage limit — try again in a moment." }, { status: 503 });
  if (gate && (gate as { allowed?: boolean; reason?: string }).allowed === false) {
    const msg = (gate as { reason?: string }).reason === "user" ? `You've reached today's scorecard-scan limit (${USER_DAILY_LIMIT}). It resets tomorrow.` : "Scorecard scanning has reached today's overall limit. It'll be available again tomorrow.";
    return NextResponse.json({ error: msg }, { status: 429 });
  }

  try {
    const candidates = await pickGeminiModels(key);
    let lastDetail = "", lastStatus = 502;
    const started = Date.now();
    for (const model of candidates) {
      if (Date.now() - started > 50000) break;   // stay inside the function's time
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: SCAN_PROMPT }, ...parts] }],
          generationConfig: { maxOutputTokens: 4000, temperature: 0, responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });
      if (resp.ok) {
        const data = await resp.json();
        const cand = data?.candidates?.[0];
        const text = ((cand?.content?.parts || []) as { text?: string }[]).map((p) => p.text || "").join("\n").trim();
        if (!text) { lastDetail = `Empty response (finishReason: ${cand?.finishReason || "unknown"}).`; continue; }
        let json: unknown = null;
        try { json = JSON.parse(text); } catch { try { json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { json = null; } }
        const scan = parseScan(json);
        if (!scan) { lastDetail = "The reader returned something that isn't a scorecard."; continue; }
        return NextResponse.json({ scan, limit: USER_DAILY_LIMIT });
      }
      lastDetail = (await resp.text()).slice(0, 400);
      console.error(`courses/scan provider error ${resp.status}:`, lastDetail);
      lastStatus = resp.status;
      if (resp.status !== 429 && resp.status !== 404) break;
    }
    return NextResponse.json({ error: lastStatus === 429 ? "The reader is busy — try again in a minute." : "Couldn't read the scorecard. Try a clearer, straight-on photo." }, { status: lastStatus === 429 ? 429 : 502 });
  } catch (e) {
    console.error("courses/scan failed:", e);
    return NextResponse.json({ error: "Couldn't read the scorecard — please try again." }, { status: 502 });
  }
}
