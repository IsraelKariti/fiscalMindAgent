import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// openspec `annual-report-agent` ("Each agent type has its own fixed planner
// tool list"): the capital declaration planner's system prompt and tool list
// are pinned character for character. A second agent type shares the engine;
// nothing it adds may move what a capital declaration request sends, because
// the provider's prompt cache reads tools → instructions → input.
//
// To accept a deliberate change of the capital prompt or tools, run this file
// once with UPDATE_CAPITAL_PINS=1 and commit the fixtures.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'test-secret-enc-key-test-secret-enc-key-test-secret',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}
process.env.ACCOUNTANT_TIMEZONE = 'Asia/Jerusalem';

const { buildSystemPrompt } = await import('../src/agents/declarationOfCapital/prompt.js');
const { toolJsonSchemas } = await import('../src/agents/declarationOfCapital/decisionTools.js');
const { CAPITAL_PROFILE } = await import('../src/agents/declarationOfCapital/profile.js');

const dir = fileURLToPath(new URL('./fixtures/capitalPins/', import.meta.url));
const update = process.env.UPDATE_CAPITAL_PINS === '1';
const NOW = new Date('2026-03-01T10:00:00Z');

function pinned(name: string, actual: string): string {
  const path = `${dir}${name}`;
  if (update || !existsSync(path)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path, actual, 'utf8');
  }
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
}

describe('capital declaration pins', () => {
  it('the system prompt for tax year 2025 is unchanged', () => {
    const actual = buildSystemPrompt(2025, NOW);
    assert.equal(actual.replaceAll('\r\n', '\n'), pinned('systemPrompt-2025.txt', actual));
  });

  it('the tool list (names, order, descriptions, schemas) is unchanged', () => {
    const actual = `${JSON.stringify(toolJsonSchemas(CAPITAL_PROFILE.tools), null, 2)}\n`;
    assert.equal(actual, pinned('tools.json', actual));
  });
});
