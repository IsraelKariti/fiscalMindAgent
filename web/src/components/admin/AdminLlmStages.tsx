import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type LlmOutageState, type LlmStage } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { getAgentUIIfKnown } from '../../agents/registry';
import { adminAgentTypeName } from '../../agents/groups';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { MarkdownPane } from '../MarkdownPane';
import { MODEL_LABELS } from './shared';
import { HeldProviderChip } from './OutageBar';

/**
 * The pipeline's LLM stages as the code defines them right now — served from
 * the same constants the call sites use (src/llm/llmStages.ts), so this
 * page cannot drift from what the app sends. One card per purpose: prompt
 * template(s) with the {{placeholders}} highlighted, the user-turn layout,
 * the response schema as a field table, the resolved model and the code
 * gate that checks the answer.
 */

/** Wraps every {{placeholder}} in a <mark> so the per-call slots stand out. */
function highlightPlaceholders(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\{\{[a-z_]+\}\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <mark key={i++} className="llm-placeholder">
        {m[0]}
      </mark>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

interface SchemaRow {
  path: string;
  type: string;
  required: boolean;
  description: string;
}

/** Strips the `null` branch of a nullable so the type column reads "string" not "string | null" twice. */
function withoutNull(schema: Record<string, unknown>): { schema: Record<string, unknown>; nullable: boolean } {
  const anyOf = schema['anyOf'] as Record<string, unknown>[] | undefined;
  if (Array.isArray(anyOf)) {
    const nonNull = anyOf.filter((s) => s['type'] !== 'null');
    if (nonNull.length !== anyOf.length && nonNull.length === 1) return { schema: nonNull[0]!, nullable: true };
  }
  const type = schema['type'];
  if (Array.isArray(type) && type.includes('null')) {
    return { schema: { ...schema, type: type.filter((t) => t !== 'null').join(' | ') }, nullable: true };
  }
  return { schema, nullable: false };
}

function typeOf(schema: Record<string, unknown>): string {
  const { schema: s, nullable } = withoutNull(schema);
  const suffix = nullable ? ' | null' : '';
  if (Array.isArray(s['enum'])) return `${(s['enum'] as unknown[]).map((v) => JSON.stringify(v)).join(' | ')}${suffix}`;
  if (s['type'] === 'array') {
    const items = (s['items'] as Record<string, unknown> | undefined) ?? {};
    return `${items['type'] === 'object' ? 'object' : typeOf(items)}[]${suffix}`;
  }
  if (typeof s['type'] === 'string') return `${s['type']}${suffix}`;
  return `${JSON.stringify(s['type'] ?? 'any')}${suffix}`;
}

/** Flattens a JSON schema into (path, type, required, description) rows; nested objects and array items indent by path. */
function schemaRows(schema: Record<string, unknown>, prefix = ''): SchemaRow[] {
  const { schema: s } = withoutNull(schema);
  const rows: SchemaRow[] = [];
  const props = s['properties'] as Record<string, Record<string, unknown>> | undefined;
  const required = new Set((s['required'] as string[] | undefined) ?? []);
  if (props) {
    for (const [name, prop] of Object.entries(props)) {
      const path = prefix ? `${prefix}.${name}` : name;
      rows.push({ path, type: typeOf(prop), required: required.has(name), description: String(prop['description'] ?? '') });
      const inner = withoutNull(prop).schema;
      if (inner['type'] === 'object' && inner['properties']) rows.push(...schemaRows(inner, path));
      if (inner['type'] === 'array') {
        const items = (inner['items'] as Record<string, unknown> | undefined) ?? {};
        if (withoutNull(items).schema['properties']) rows.push(...schemaRows(items, `${path}[]`));
      }
    }
  }
  return rows;
}

export function Pane({ children, tone, ltr }: { children: ReactNode; tone: string; ltr?: boolean }) {
  return (
    <pre className={`llm-pane llm-pane-${tone}`} dir={ltr ? 'ltr' : 'auto'} style={{ textAlign: ltr ? 'left' : 'right' }}>
      {children}
    </pre>
  );
}

/** The response schema (or one tool's parameters) as a field table (or the raw JSON), with the label and the toggle. */
export function SchemaBlock({ schema, variant, label }: { schema: Record<string, unknown>; variant?: string; label?: string }) {
  const { t } = useT();
  const [rawSchema, setRawSchema] = useState(false);
  const rows = useMemo(() => schemaRows(schema), [schema]);
  return (
    <>
      <div className="llm-stage-label">
        {label ?? t.llmStageSchema}
        {variant && <span className="muted"> · {variant}</span>}
        <button type="button" className="btn btn-link" onClick={() => setRawSchema((r) => !r)} style={{ marginInlineStart: 8 }}>
          {t.llmStageRawSchema}
        </button>
      </div>
      {rawSchema ? (
        <div className="llm-pane-wrap llm-pane-copy-right">
          <CopyButton text={JSON.stringify(schema, null, 2)} title={t.copyText} />
          <Pane tone="schema" ltr>
            {JSON.stringify(schema, null, 2)}
          </Pane>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table" dir="ltr" style={{ textAlign: 'left' }}>
            <thead>
              <tr>
                <th>{t.llmStageSchemaField}</th>
                <th>{t.llmStageSchemaType}</th>
                <th>{t.llmStageSchemaRequired}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.path}>
                  <td className="mono" style={{ paddingInlineStart: 8 + 14 * (r.path.split('.').length - 1) }}>
                    {r.path}
                  </td>
                  <td className="mono">{r.type}</td>
                  <td>{r.required ? '✓' : ''}</td>
                  <td className="muted" dir="auto">
                    {r.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/**
 * The tools of a tool-call stage (the planner, openspec `planner-answer-tools`):
 * one block per tool — its name, the description the model reads, and its flat
 * parameters as the same field table a response schema gets.
 */
function ToolsBlock({ tools, continuation }: { tools: LlmStage['tools'] & object; continuation: LlmStage['continuation'] }) {
  const { t } = useT();
  return (
    <div className="llm-pane-wrap llm-pane-copy-left">
      <div className="llm-stage-label">
        {t.llmStageTools} <span className="muted">· {tools.length}</span>
      </div>
      {continuation && (
        <p className="muted llm-stage-continuation">
          {t.llmStageContinuation(continuation.terminalTools.join(', '), continuation.maxTurns)}
        </p>
      )}
      {tools.map((tool) => (
        <div key={tool.name} className="llm-stage-tool">
          <div dir="ltr" style={{ textAlign: 'left' }}>
            <span className="badge badge-neutral mono">{tool.name}</span>
            <span className="muted" style={{ marginInlineStart: 8 }}>
              {tool.description}
            </span>
          </div>
          <SchemaBlock schema={tool.parameters} label={t.llmStageToolParams} />
        </div>
      ))}
    </div>
  );
}

/**
 * One prompt variant: the system prompt and, when the variant has a schema of
 * its own (the extraction stage — one variant per document type), that schema
 * right under it. Collapsed by default when the stage has many variants.
 */
function PromptVariant({ prompt, many }: { prompt: LlmStage['prompts'][number]; many: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(!many);
  return (
    <div className="llm-pane-wrap llm-pane-copy-left">
      <div
        className="llm-stage-label"
        onClick={many ? () => setOpen((o) => !o) : undefined}
        role={many ? 'button' : undefined}
        style={many ? { cursor: 'pointer' } : undefined}
      >
        {many && <span className="mono">{open ? '▾' : '▸'} </span>}
        {t.llmStageSystemPrompt}
        {many && <span className="muted"> · {prompt.variant}</span>}
      </div>
      {open && (
        <>
          <CopyButton text={prompt.systemPrompt} title={t.copyText} />
          {/* Prompt files are markdown: rendered, with the {{placeholders}} still highlighted. */}
          <MarkdownPane tone="system" text={prompt.systemPrompt} highlightPlaceholders />
          {prompt.schema && <SchemaBlock schema={prompt.schema} variant={prompt.variant} />}
          {/* The annual report planner: its own tool names, ending tools and step limit. */}
          {prompt.tools && <ToolsBlock tools={prompt.tools} continuation={prompt.continuation} />}
        </>
      )}
    </div>
  );
}

function StageCard({ stage, onViewCalls, holds }: { stage: LlmStage; onViewCalls: () => void; holds: LlmOutageState['holds'] | null }) {
  const { t } = useT();
  // The button opens the calls screen: shown only to a viewer who may open that screen.
  const { can } = useViewer();
  const [open, setOpen] = useState(false);
  const many = stage.prompts.length > 1;
  return (
    <section className="card llm-stage-card">
      <header className="llm-stage-head" onClick={() => setOpen((o) => !o)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen((o) => !o)}>
        <div>
          <h3 style={{ margin: 0 }}>{stage.title}</h3>
          <div className="muted mono" dir="ltr" style={{ textAlign: 'left' }}>
            {stage.purpose} · {t.llmStageGate}: {stage.gate}
          </div>
        </div>
        <div className="llm-stage-meta" dir="ltr">
          {/* One model line per agent type that runs the stage (openspec `agent-type-model-settings`). */}
          {stage.models.map((m) => {
            const ui = getAgentUIIfKnown(m.agentType);
            return (
              <span key={m.agentType} className="llm-stage-models" data-agent-type={m.agentType}>
                <span className="badge badge-neutral">
                  <span dir="rtl">{ui ? adminAgentTypeName(ui, t) : m.agentType}</span> · {t.llmStageModel}: {MODEL_LABELS[m.model] ?? m.model} ({m.provider})
                </span>
                {/* A held provider (openspec `llm-provider-outage`). */}
                <HeldProviderChip provider={m.provider} holds={holds} />
                {/* The backup model on another provider (openspec `llm-model-settings`), or none. */}
                <span className="badge badge-neutral">
                  {t.llmBackupLabel}: {m.backupModel ? `${MODEL_LABELS[m.backupModel] ?? m.backupModel} (${m.backupProvider})` : t.llmBackupNone}
                </span>
              </span>
            );
          })}
          <span className="badge badge-neutral">
            {t.llmStageTemperature}: {stage.temperature}
          </span>
        </div>
      </header>
      {open && (
        <div className="llm-stage-body">
          <p className="muted mono" dir="ltr" style={{ textAlign: 'left' }}>
            {t.llmStageFile}: {stage.file}
          </p>
          {stage.placeholders.length > 0 && (
            <p className="muted" dir="ltr" style={{ textAlign: 'left' }}>
              {t.llmStagePlaceholders}:{' '}
              {stage.placeholders.map((p) => (
                <mark key={p} className="llm-placeholder" style={{ marginInlineEnd: 6 }}>
                  {`{{${p}}}`}
                </mark>
              ))}
            </p>
          )}
          {stage.prompts.map((p) => (
            <PromptVariant key={p.variant} prompt={p} many={many} />
          ))}
          {stage.query.map((q) => (
            <div key={q.variant} className="llm-pane-wrap llm-pane-copy-left">
              <div className="llm-stage-label">
                {t.llmStageQuery}
                {stage.query.length > 1 && <span className="muted"> · {q.variant}</span>}
              </div>
              <Pane tone="input" ltr>
                {q.parts.map((part, i) => (
                  <div key={i} className={part.kind === 'binary' ? 'llm-binary-part' : undefined}>
                    {part.kind === 'binary' ? `[${t.llmStageBinaryPart}: ${part.body}]` : highlightPlaceholders(part.body)}
                  </div>
                ))}
              </Pane>
            </div>
          ))}
          {/* The stage-level answer: its tools, or its schema unless every variant showed its own. */}
          {stage.tools ? <ToolsBlock tools={stage.tools} continuation={stage.continuation} /> : stage.schema && stage.prompts.some((p) => !p.schema) && <SchemaBlock schema={stage.schema} />}
          <Gate permission="screen.llm_calls">
            <div style={{ marginTop: 8 }}>
              <button type="button" className="btn" onClick={onViewCalls}>
                {t.llmStageViewCalls}
              </button>
            </div>
          </Gate>
        </div>
      )}
    </section>
  );
}

export function AdminLlmStages({ onViewCalls }: { onViewCalls: () => void }) {
  const { t } = useT();
  const [stages, setStages] = useState<LlmStage[] | null>(null);
  const [outage, setOutage] = useState<LlmOutageState | null>(null);
  useEffect(() => {
    api.adminGetLlmOutage().then(setOutage).catch(() => {});
  }, []);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .adminListLlmStages()
      .then(({ stages: s }) => setStages(s))
      .catch(() => setError(t.llmStagesLoadFailed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="admin-page">
      <h2>{t.llmStagesTitle}</h2>
      <p className="muted">{t.llmStagesDesc}</p>
      {error && <div className="error-banner">{error}</div>}
      {!stages && !error && <p className="muted">{t.loading}</p>}
      {stages && stages.map((s) => <StageCard key={s.purpose} stage={s} onViewCalls={onViewCalls} holds={outage?.holds ?? null} />)}
    </div>
  );
}
