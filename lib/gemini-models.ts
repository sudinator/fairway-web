// lib/gemini-models.ts — 212.180: which Gemini models this key can use, shared by the server routes that call Gemini
// (the scorecard reader; app/api/analyze-round keeps its own copy of the same logic from 0123). Lightweight "flash"
// models, non-experimental, newest first; an env override (GEMINI_MODEL) always wins; a fixed fallback list if
// discovery fails. Cached for an hour per instance.
const MODEL_DISCOVERY_TIMEOUT_MS = 5000;
export const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];
let cachedModels: string[] = [];
let cachedAt = 0;
const MODEL_CACHE_MS = 1000 * 60 * 60;

export async function pickGeminiModels(key: string): Promise<string[]> {
  const override = (process.env.GEMINI_MODEL || "").trim();
  if (override) return [override, ...FALLBACK_MODELS];
  if (cachedModels.length && Date.now() - cachedAt < MODEL_CACHE_MS) return [...cachedModels, ...FALLBACK_MODELS];
  try {
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`, { signal: AbortSignal.timeout(MODEL_DISCOVERY_TIMEOUT_MS) });
    if (!resp.ok) return FALLBACK_MODELS;
    const data = await resp.json();
    const all: { name?: string; supportedGenerationMethods?: string[] }[] = data?.models || [];
    const usable = all
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => String(m.name || "").replace(/^models\//, ""))
      .filter((n) => n.includes("flash"));
    const ranked = usable.filter((n) => !/exp|preview|thinking/i.test(n)).sort().reverse();
    const chosen = (ranked.length ? ranked : usable).slice(0, 4);
    if (chosen.length) { cachedModels = chosen; cachedAt = Date.now(); return [...chosen, ...FALLBACK_MODELS]; }
    return FALLBACK_MODELS;
  } catch {
    return FALLBACK_MODELS;
  }
}
