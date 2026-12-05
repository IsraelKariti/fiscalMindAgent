import 'dotenv/config';

/**
 * The harness pays for its model calls with its own API keys, never with the
 * keys the local app runs on. Called by run.ts BEFORE the platform modules are
 * imported: src/config/env.ts reads process.env once, at import, so the swap
 * below is what every provider client then sees.
 *
 * - Anthropic: EVALS_ANTHROPIC_API_KEY only. The app's ANTHROPIC_API_KEY is
 *   removed from this process, so a run without the evals key cannot spend on
 *   the app's key — the Claude models are simply unavailable to it.
 * - OpenAI / Gemini: EVALS_OPENAI_API_KEY / EVALS_GEMINI_API_KEY when set;
 *   without one the run keeps the app's key of that provider.
 */
export function useEvalsKeys(): void {
  const own = (name: string): string | undefined => {
    const v = process.env[name]?.trim();
    return v ? v : undefined;
  };
  const anthropic = own('EVALS_ANTHROPIC_API_KEY');
  if (anthropic) process.env.ANTHROPIC_API_KEY = anthropic;
  else delete process.env.ANTHROPIC_API_KEY;
  const openai = own('EVALS_OPENAI_API_KEY');
  if (openai) process.env.OPENAI_API_KEY = openai;
  const gemini = own('EVALS_GEMINI_API_KEY');
  if (gemini) process.env.GEMINI_API_KEY = gemini;
}
