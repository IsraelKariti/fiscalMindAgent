// Fictional data of the overview, costs, versions and fallbacks tabs (openspec
// `visual-permissions`, task 4.2). The overview tab itself draws from the
// accountants list (./accountants.ts); the three other tabs each have one
// request. The figures tell one story with that list:
//   Dana  – two agents on Claude Sonnet 5 and Gemini 3.5 Flash; her annual
//           report agent started 40 days ago.
//   Yossi – one agent on Gemini 3.5 Flash that was switched off 11 days ago.
// The sums stay under the lifetime usage of the accountants list.
import type { FallbackModelCard, FallbacksReply, LlmDailyUsage, VersionCostReply, VersionStageSummary, VersionSummary } from '../../api';
import type { Fixture } from '../sampleTransport';
import { ACCOUNTANT_ID, AGENT_ID, daysAgo, minutesAgo } from './people';

const CAPITAL = 'declaration_of_capital';
const ANNUAL = 'annual_report_assistant';
const SONNET = 'claude-sonnet-5';
const GEMINI = 'gemini-3.5-flash';
const GPT_MINI = 'gpt-5.4-mini';

// ---------------------------------------------------------------------------
// The costs tab: GET /admin/llm-usage/daily?days=N
// ---------------------------------------------------------------------------

/** Tokens per spent dollar of one model, in the ratio of the accountants list. */
interface TokenMix {
  input: number;
  output: number;
  thinking: number;
  cached: number;
  cacheWrite: number;
}
const MIX: Record<string, TokenMix> = {
  [SONNET]: { input: 261_700, output: 16_800, thinking: 5_200, cached: 211_700, cacheWrite: 22_300 },
  [GEMINI]: { input: 697_000, output: 61_200, thinking: 0, cached: 0, cacheWrite: 0 },
};

/** One line of the spend: an agent on a model, the days it worked (counted back from today) and its usual spend of a work day. */
interface UsageSeries {
  userId: string;
  agentInstanceId: string;
  agentType: string;
  instanceName: string;
  model: string;
  /** The first day it worked, in days before today. */
  from: number;
  /** The last day it worked, in days before today. */
  to: number;
  usdPerDay: number;
}
const USAGE_SERIES: UsageSeries[] = [
  { userId: ACCOUNTANT_ID.dana, agentInstanceId: AGENT_ID.danaCapital, agentType: CAPITAL, instanceName: 'הצהרת הון', model: SONNET, from: 139, to: 0, usdPerDay: 0.16 },
  { userId: ACCOUNTANT_ID.dana, agentInstanceId: AGENT_ID.danaCapital, agentType: CAPITAL, instanceName: 'הצהרת הון', model: GEMINI, from: 139, to: 0, usdPerDay: 0.022 },
  { userId: ACCOUNTANT_ID.dana, agentInstanceId: AGENT_ID.danaAnnual, agentType: ANNUAL, instanceName: 'דוח שנתי', model: SONNET, from: 40, to: 0, usdPerDay: 0.09 },
  { userId: ACCOUNTANT_ID.dana, agentInstanceId: AGENT_ID.danaAnnual, agentType: ANNUAL, instanceName: 'דוח שנתי', model: GEMINI, from: 40, to: 0, usdPerDay: 0.012 },
  { userId: ACCOUNTANT_ID.yossi, agentInstanceId: AGENT_ID.yossiCapital, agentType: CAPITAL, instanceName: 'הצהרת הון', model: GEMINI, from: 74, to: 11, usdPerDay: 0.016 },
];

/** A local day some days before today, as "YYYY-MM-DD". */
function dayBefore(daysBack: number): { key: string; weekend: boolean } {
  const date = new Date();
  date.setDate(date.getDate() - daysBack);
  const two = (n: number) => String(n).padStart(2, '0');
  // Friday and Saturday: almost no client writes.
  return { key: `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`, weekend: date.getDay() === 5 || date.getDay() === 6 };
}

/** A number between 0 and 1 that is always the same for the same day and line, so every range shows the same days. */
function wobble(daysBack: number, line: number): number {
  const x = Math.sin(daysBack * 12.9898 + line * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function usageRowsOf(daysBack: number): LlmDailyUsage[] {
  const { key, weekend } = dayBefore(daysBack);
  const rows: LlmDailyUsage[] = [];
  USAGE_SERIES.forEach((series, line) => {
    if (daysBack > series.from || daysBack < series.to) return;
    const busy = (0.45 + 1.1 * wobble(daysBack, line)) * (weekend ? 0.12 : 1);
    const cost = Math.round(series.usdPerDay * busy * 10_000) / 10_000;
    const mix = MIX[series.model]!;
    rows.push({
      day: key,
      userId: series.userId,
      agentInstanceId: series.agentInstanceId,
      agentType: series.agentType,
      instanceName: series.instanceName,
      model: series.model,
      inputTokens: Math.round(mix.input * cost),
      outputTokens: Math.round(mix.output * cost),
      thinkingTokens: Math.round(mix.thinking * cost),
      cachedTokens: Math.round(mix.cached * cost),
      cacheWriteTokens: Math.round(mix.cacheWrite * cost),
      cost,
    });
  });
  return rows;
}

function dailyUsage(days: number): { since: string; rows: LlmDailyUsage[] } {
  const rows: LlmDailyUsage[] = [];
  for (let daysBack = days - 1; daysBack >= 0; daysBack -= 1) rows.push(...usageRowsOf(daysBack));
  return { since: dayBefore(days - 1).key, rows };
}

/** What the fictional agents spent today: the settings tab shows it next to the daily cap. */
export function sampleSpendToday(): number {
  return Math.round(usageRowsOf(0).reduce((sum, row) => sum + (row.cost ?? 0), 0) * 100) / 100;
}

// ---------------------------------------------------------------------------
// The versions tab: GET /admin/version-cost
// ---------------------------------------------------------------------------

/** One stage of a version as it is counted: purpose, calls, failed calls, cost, input tokens per call, output tokens per call, share of cached tokens. */
type StageCount = readonly [purpose: string, calls: number, failed: number, cost: number, avgInput: number, avgOutput: number, cacheShare: number];

interface VersionCount {
  version: string | null;
  firstAt: string;
  lastAt: string;
  /** Planner runs that ended a turn, and files whose content was read. */
  cycles: number;
  documents: number;
  stages: StageCount[];
}

/** Newest first; the last entry holds the calls from before the version was stored. */
const VERSION_COUNTS: VersionCount[] = [
  {
    version: 'a3f9c21',
    firstAt: daysAgo(6, 11, 20),
    lastAt: minutesAgo(20),
    cycles: 41,
    documents: 36,
    stages: [
      ['planner', 96, 1, 0.98, 5_900, 720, 0.81],
      ['file_content_extraction', 38, 0, 0.29, 7_400, 610, 0],
      ['message_judge', 52, 0, 0.081, 2_300, 95, 0],
      ['file_classification', 40, 0, 0.074, 3_100, 140, 0],
      ['injection_detection_llm', 61, 0, 0.031, 820, 40, 0],
      ['file_splitting', 9, 0, 0.021, 4_600, 180, 0],
      ['questionnaire_schema_mapping', 3, 0, 0.006, 3_900, 310, 0],
    ],
  },
  {
    version: '7be04d5',
    firstAt: daysAgo(19, 9, 40),
    lastAt: daysAgo(6, 11, 5),
    cycles: 70,
    documents: 60,
    stages: [
      ['planner', 171, 2, 1.86, 6_800, 760, 0.74],
      ['file_content_extraction', 62, 1, 0.46, 7_350, 620, 0],
      ['message_judge', 88, 0, 0.13, 2_300, 96, 0],
      ['file_classification', 66, 0, 0.12, 3_050, 140, 0],
      ['injection_detection_llm', 104, 0, 0.052, 815, 40, 0],
      ['file_splitting', 14, 0, 0.033, 4_700, 175, 0],
      ['questionnaire_schema_mapping', 5, 0, 0.011, 3_950, 300, 0],
    ],
  },
  {
    // A version that lived one afternoon: few calls, so its card says its figures are weak.
    version: 'c18e6f0',
    firstAt: daysAgo(20, 13, 10),
    lastAt: daysAgo(20, 17, 45),
    cycles: 2,
    documents: 0,
    stages: [
      ['planner', 4, 1, 0.052, 7_100, 800, 0.6],
      ['injection_detection_llm', 2, 0, 0.001, 810, 40, 0],
    ],
  },
  {
    version: '4d2a9b7',
    firstAt: daysAgo(62, 8, 15),
    lastAt: daysAgo(20, 12, 50),
    cycles: 205,
    documents: 172,
    stages: [
      ['planner', 498, 6, 5.94, 7_900, 810, 0.69],
      ['file_content_extraction', 181, 3, 1.52, 7_900, 640, 0],
      ['file_classification', 190, 1, 0.35, 3_000, 145, 0],
      ['injection_detection_llm', 310, 0, 0.155, 820, 41, 0],
      ['file_splitting', 41, 0, 0.098, 4_800, 180, 0],
      ['questionnaire_schema_mapping', 14, 0, 0.031, 4_000, 305, 0],
    ],
  },
  {
    version: null,
    firstAt: daysAgo(139, 9, 0),
    lastAt: daysAgo(62, 8, 0),
    cycles: 240,
    documents: 190,
    stages: [
      ['planner', 612, 11, 7.49, 9_400, 850, 0.52],
      ['file_content_extraction', 205, 4, 2.02, 8_300, 660, 0],
      ['file_classification', 214, 2, 0.41, 3_100, 150, 0],
      ['injection_detection_llm', 350, 1, 0.18, 830, 42, 0],
    ],
  },
];

/** The change against the older figure, as the server gives it: null when either side is missing. */
function change(current: number | null, previous: number | null | undefined): number | null {
  if (current === null || previous === null || previous === undefined || previous === 0) return null;
  return (current - previous) / previous;
}

function versionOf(count: VersionCount): VersionSummary {
  const stages = count.stages.map(
    ([purpose, calls, failed, cost, avgInputTokens, avgOutputTokens, cacheShare]): VersionStageSummary => ({
      purpose,
      calls,
      failed,
      cost,
      unpriced: 0,
      avgCost: cost / calls,
      avgInputTokens,
      avgOutputTokens,
      cacheShare,
      avgCostDelta: null,
      avgInputTokensDelta: null,
    }),
  );
  const planner = stages.find((stage) => stage.purpose === 'planner');
  const extraction = stages.find((stage) => stage.purpose === 'file_content_extraction');
  const calls = stages.reduce((sum, stage) => sum + stage.calls, 0);
  return {
    version: count.version,
    firstAt: count.firstAt,
    lastAt: count.lastAt,
    // Days from the first to the last call, counting the first day.
    daysActive: Math.floor((new Date(count.lastAt).getTime() - new Date(count.firstAt).getTime()) / 86_400_000) + 1,
    calls,
    failed: stages.reduce((sum, stage) => sum + stage.failed, 0),
    cost: stages.reduce((sum, stage) => sum + stage.cost, 0),
    unpriced: 0,
    cycles: count.cycles,
    documents: count.documents,
    costPerCycle: planner && count.cycles > 0 ? planner.cost / count.cycles : null,
    costPerDocument: extraction && count.documents > 0 ? extraction.cost / count.documents : null,
    plannerCalls: planner?.calls ?? 0,
    plannerInputTokensAvg: planner?.avgInputTokens ?? null,
    costPerCycleDelta: null,
    costPerDocumentDelta: null,
    plannerInputTokensDelta: null,
    fewCalls: calls < 10,
    stages,
  };
}

/** Every version with its change against the version before it. The entry with no version is compared with nothing. */
function sampleVersions(): VersionSummary[] {
  const versions = VERSION_COUNTS.map(versionOf);
  for (let i = 0; i < versions.length - 1; i += 1) {
    const current = versions[i]!;
    const previous = versions[i + 1]!;
    if (current.version === null || previous.version === null) continue;
    current.costPerCycleDelta = change(current.costPerCycle, previous.costPerCycle);
    current.costPerDocumentDelta = change(current.costPerDocument, previous.costPerDocument);
    current.plannerInputTokensDelta = change(current.plannerInputTokensAvg, previous.plannerInputTokensAvg);
    for (const stage of current.stages) {
      const before = previous.stages.find((other) => other.purpose === stage.purpose);
      stage.avgCostDelta = change(stage.avgCost, before?.avgCost);
      stage.avgInputTokensDelta = change(stage.avgInputTokens, before?.avgInputTokens);
    }
  }
  return versions;
}

const VERSION_COST = {
  versions: sampleVersions(),
  instances: [
    { id: AGENT_ID.danaCapital, name: 'הצהרת הון', accountantEmail: 'dana.levi@example.com' },
    { id: AGENT_ID.danaAnnual, name: 'דוח שנתי', accountantEmail: 'dana.levi@example.com' },
    { id: AGENT_ID.yossiCapital, name: 'הצהרת הון', accountantEmail: 'yossi.cohen@example.com' },
  ],
} satisfies VersionCostReply;

// ---------------------------------------------------------------------------
// The fallbacks tab: GET /admin/llm-fallbacks?days=N
// ---------------------------------------------------------------------------

const PROVIDER: Record<string, string> = { [SONNET]: 'anthropic', [GEMINI]: 'gemini', [GPT_MINI]: 'openai' };

/** The calls of 30 days that a model answered or failed as the first one asked. */
const AIMED_CALLS: { model: string; purpose: string; ok: number; failed: number }[] = [
  { model: SONNET, purpose: 'planner', ok: 1180, failed: 9 },
  { model: GEMINI, purpose: 'file_content_extraction', ok: 420, failed: 4 },
  { model: GEMINI, purpose: 'file_classification', ok: 445, failed: 2 },
  { model: GEMINI, purpose: 'file_splitting', ok: 96, failed: 0 },
  { model: GEMINI, purpose: 'questionnaire_schema_mapping', ok: 31, failed: 0 },
  { model: GPT_MINI, purpose: 'message_judge', ok: 590, failed: 14 },
  { model: GPT_MINI, purpose: 'injection_detection_llm', ok: 705, failed: 6 },
];

/** The calls of 30 days that the backup model of a stage took, with the reason. A held provider never got the call itself. */
const BACKUP_CALLS: { model: string; from: string; purpose: string; reason: string; ok: number; failed: number }[] = [
  { model: GEMINI, from: SONNET, purpose: 'planner', reason: 'timeout', ok: 5, failed: 0 },
  { model: GEMINI, from: SONNET, purpose: 'planner', reason: 'error', ok: 2, failed: 1 },
  { model: SONNET, from: GEMINI, purpose: 'file_content_extraction', reason: 'timeout', ok: 3, failed: 0 },
  { model: SONNET, from: GEMINI, purpose: 'file_content_extraction', reason: 'network', ok: 1, failed: 0 },
  { model: SONNET, from: GEMINI, purpose: 'file_classification', reason: 'error', ok: 1, failed: 0 },
  { model: GEMINI, from: GPT_MINI, purpose: 'message_judge', reason: 'provider held', ok: 38, failed: 1 },
  { model: GEMINI, from: GPT_MINI, purpose: 'message_judge', reason: 'error', ok: 12, failed: 0 },
  { model: GEMINI, from: GPT_MINI, purpose: 'message_judge', reason: 'timeout', ok: 2, failed: 0 },
  { model: GEMINI, from: GPT_MINI, purpose: 'injection_detection_llm', reason: 'provider held', ok: 44, failed: 0 },
  { model: GEMINI, from: GPT_MINI, purpose: 'injection_detection_llm', reason: 'error', ok: 5, failed: 0 },
];

/** How much of the 30 days each period holds. */
const PERIOD_SIZE: Record<string, number> = { '7': 0.25, '30': 1, '90': 2.6, all: 3.4 };

const shareOf = (fellBack: number, aimed: number): number => (aimed > 0 ? fellBack / aimed : 0);

/** The cards of one period, counted the way the server counts them (src/analytics/llmFallbacks.ts). */
function fallbackCards(size: number): FallbackModelCard[] {
  const scaled = (n: number) => Math.round(n * size);
  const cards = [GPT_MINI, SONNET, GEMINI].map((model): FallbackModelCard => {
    const byStage = new Map<string, { aimed: number; fellBack: number }>();
    const stage = (purpose: string) => byStage.get(purpose) ?? byStage.set(purpose, { aimed: 0, fellBack: 0 }).get(purpose)!;
    const byReason = new Map<string, number>();
    let aimed = 0;
    let ownErrors = 0;
    let fellBack = 0;
    let held = 0;
    let backupAnswered = 0;
    let backupFailed = 0;
    for (const row of AIMED_CALLS.filter((r) => r.model === model)) {
      const calls = scaled(row.ok) + scaled(row.failed);
      aimed += calls;
      ownErrors += scaled(row.failed);
      stage(row.purpose).aimed += calls;
    }
    for (const row of BACKUP_CALLS.filter((r) => r.from === model)) {
      const calls = scaled(row.ok) + scaled(row.failed);
      if (calls === 0) continue;
      fellBack += calls;
      byReason.set(row.reason, (byReason.get(row.reason) ?? 0) + calls);
      stage(row.purpose).fellBack += calls;
      if (row.reason === 'provider held') {
        held += calls;
        aimed += calls;
        stage(row.purpose).aimed += calls;
      }
      backupAnswered += scaled(row.ok);
      backupFailed += scaled(row.failed);
    }
    const fromModels = new Map<string, number>();
    let took = 0;
    let answered = 0;
    for (const row of BACKUP_CALLS.filter((r) => r.model === model)) {
      const calls = scaled(row.ok) + scaled(row.failed);
      if (calls === 0) continue;
      took += calls;
      answered += scaled(row.ok);
      fromModels.set(row.from, (fromModels.get(row.from) ?? 0) + calls);
    }
    return {
      model,
      provider: PROVIDER[model]!,
      primary:
        aimed > 0
          ? {
              aimed,
              fellBack,
              share: shareOf(fellBack, aimed),
              failedNoBackup: Math.max(0, ownErrors - (fellBack - held)),
              backupAnswered,
              backupFailed,
              byReason: [...byReason.entries()].map(([reason, calls]) => ({ reason, calls })).sort((a, b) => b.calls - a.calls),
              byStage: [...byStage.entries()]
                .map(([purpose, s]) => ({ purpose, aimed: s.aimed, fellBack: s.fellBack, share: shareOf(s.fellBack, s.aimed) }))
                .sort((a, b) => b.share - a.share || b.aimed - a.aimed),
            }
          : null,
      asBackup: took > 0 ? { took, answered, fromModels: [...fromModels.entries()].map(([from, calls]) => ({ model: from, calls })).sort((a, b) => b.calls - a.calls) } : null,
    };
  });
  return cards.sort((a, b) => (b.primary?.share ?? 0) - (a.primary?.share ?? 0) || (b.primary?.aimed ?? 0) - (a.primary?.aimed ?? 0));
}

function fallbacks(days: number | null): FallbacksReply {
  const models = fallbackCards(PERIOD_SIZE[days === null ? 'all' : String(days)] ?? 1);
  const aimed = models.reduce((sum, card) => sum + (card.primary?.aimed ?? 0), 0);
  const fellBack = models.reduce((sum, card) => sum + (card.primary?.fellBack ?? 0), 0);
  return {
    days,
    since: days === null ? null : daysAgo(days, 0, 0),
    // Backup calls are marked since 64 days ago: a longer period says since when its figures are exact.
    firstMarkedAt: daysAgo(64, 15, 30),
    oldestInPeriod: daysAgo(days === null ? 139 : days - 1, 9, 0),
    totals: { aimed, fellBack, share: shareOf(fellBack, aimed) },
    models,
  };
}

export const OVERVIEW_FIXTURES: Fixture[] = [
  {
    path: '/admin/llm-usage/daily',
    reply: ({ query }) => {
      const days = Number(query.get('days'));
      return dailyUsage(days === 7 || days === 90 ? days : 30);
    },
  },
  { path: '/admin/version-cost', answer: VERSION_COST },
  {
    path: '/admin/llm-fallbacks',
    reply: ({ query }) => {
      const days = Number(query.get('days'));
      return fallbacks(days === 7 || days === 30 || days === 90 ? days : null);
    },
  },
];
