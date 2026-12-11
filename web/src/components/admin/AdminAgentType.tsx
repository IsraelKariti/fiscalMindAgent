import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, type AgentTypeDetails, type CacheMarkKind } from '../../api';
import { getAgentUIIfKnown } from '../../agents/registry';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { MarkdownPane } from '../MarkdownPane';
import { SchemaBlock } from './AdminLlmStages';
import { AgentTypeModels } from './AgentTypeModels';
import { splitTemplateParts } from './templateParts';
import type { AgentTypeTab } from './route';

interface Props {
  agentType: string;
  /** The open tab; it is part of the address (openspec `agent-type-model-settings`). */
  tab: AgentTypeTab;
  onTab: (tab: AgentTypeTab) => void;
  /** Back to the list of agent types. */
  onBack: () => void;
}

/** The title and the one-line note that open a part of the request (tools, system instructions, input). */
function GroupHead({ title, desc, count }: { title: string; desc: string; count: number }) {
  return (
    <div className="agent-type-group-head">
      <h3>
        {title} <span className="muted">· {count}</span>
      </h3>
      <p className="muted">{desc}</p>
    </div>
  );
}

/** The name of a block exactly as the request writes it: the one English text of the screen. */
function BlockName({ name }: { name: string }) {
  return (
    <span className="badge badge-neutral mono" dir="ltr">
      {name}
    </span>
  );
}

/**
 * A cache mark between two blocks: everything sent up to here is stored by the
 * provider. `num` is its place among the marks of the request, in send order.
 */
function CacheMark({ kind, num }: { kind: CacheMarkKind; num: number }) {
  const { t } = useT();
  return (
    <div className="agent-type-cache-mark" data-cache-mark={kind} data-cache-mark-num={num}>
      <span className="agent-type-cache-num">{num}</span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
        <path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      </svg>
      <span>{t.agentTypeCacheMarks[kind] ?? kind}</span>
    </div>
  );
}

/**
 * A card that opens and closes on a click on its top (title and note): no
 * separate button. A click inside the open body does not close it, so the
 * text can be selected.
 */
function FoldCard({ head, note, defaultOpen, children }: { head: ReactNode; note?: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const toggle = () => setOpen((o) => !o);
  return (
    <section className={`card agent-type-fold ${open ? 'open' : ''}`}>
      <div
        className="agent-type-fold-top"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        }}
      >
        <div className="agent-type-block-head">
          {head}
          <span className="agent-type-fold-arrow" aria-hidden="true">
            ‹
          </span>
        </div>
        {note && <p className="muted agent-type-note">{note}</p>}
      </div>
      {open && children}
    </section>
  );
}

/** A part title as the template writes it: a name in backticks (a tool, a field) is shown as code, left to right. */
function PartTitle({ title }: { title: string }) {
  return (
    <span className="agent-type-part-title">
      {title.split('`').map((piece, i) =>
        i % 2 === 1 ? (
          <code key={i} dir="ltr">
            {piece}
          </code>
        ) : (
          piece
        ),
      )}
    </span>
  );
}

/**
 * The prompt template shown as its parts (openspec `admin-agent-type-page`,
 * "The template block is shown as parts"): one row per part, closed until
 * clicked, with one control that opens or closes them all. A way to show the
 * text only: the planner still sends the template as one text.
 */
function TemplateParts({ text }: { text: string }) {
  const { t } = useT();
  const parts = useMemo(() => splitTemplateParts(text), [text]);
  // A template with no titles is one part: it is shown open, as the whole text was before.
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(parts.length === 1 ? [0] : []));
  const allOpen = parts.length > 0 && open.size === parts.length;
  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  return (
    <div className="agent-type-parts" data-template-parts={parts.length}>
      <div className="agent-type-parts-bar">
        <button type="button" className="btn btn-ghost" data-parts-toggle-all onClick={() => setOpen(new Set(allOpen ? [] : parts.map((_, i) => i)))}>
          {allOpen ? t.agentTypePartsCloseAll : t.agentTypePartsOpenAll}
        </button>
        <CopyButton text={text} label={t.agentTypeCopyBlock} />
      </div>
      {parts.map((part, index) => {
        const isOpen = open.has(index);
        return (
          <div key={index} className={`agent-type-part ${isOpen ? 'open' : ''}`} data-template-part={index}>
            <div
              className="agent-type-part-top"
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => toggle(index)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggle(index);
                }
              }}
            >
              <PartTitle title={part.title || t.agentTypePartOpening} />
              <span className="agent-type-part-arrow" aria-hidden="true">
                ‹
              </span>
            </div>
            {isOpen && (
              <div className="llm-pane-wrap llm-pane-copy-left">
                <CopyButton text={part.text} title={t.agentTypeCopyPart} />
                {/* The part text as the template writes it; the per-client {{variables}} stay visible and highlighted. */}
                <MarkdownPane tone="system" text={part.text} highlightPlaceholders />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * One agent type as its planner sends it to the model (openspec
 * `admin-agent-type-page`): every block in the order of the request — the
 * tools, the system instructions, the input — each in its own card, with the
 * cache marks between them; then the variables, the intake questions and the
 * document types. Served from the lists the planner itself reads, so it cannot
 * drift from the request. Read-only; Hebrew except for the block names and the
 * texts the model itself receives.
 */
export function AdminAgentType({ agentType, tab, onTab, onBack }: Props) {
  const { t } = useT();
  const ui = getAgentUIIfKnown(agentType);
  const [details, setDetails] = useState<AgentTypeDetails | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'notFound' | 'failed'>('loading');

  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setState('loading');
    api
      .adminGetAgentType(agentType)
      .then((d) => {
        if (cancelled) return;
        setDetails(d);
        setState('ready');
      })
      .catch((err) => {
        if (!cancelled) setState(err instanceof ApiError && err.status === 404 ? 'notFound' : 'failed');
      });
    return () => {
      cancelled = true;
    };
  }, [agentType]);

  // The place of each cache mark among the marks of the request, in send order: system blocks, then input blocks.
  const markNums = new Map<string, number>();
  for (const block of details?.systemBlocks ?? []) if (block.cacheMark) markNums.set(`system:${block.key}`, markNums.size + 1);
  for (const block of details?.inputBlocks ?? []) if (block.cacheMark) markNums.set(`input:${block.name}`, markNums.size + 1);

  const breadcrumbs = (
    <nav className="breadcrumbs" aria-label={t.adminAgentsTitle}>
      <button className="breadcrumb-link" onClick={onBack}>
        {t.adminAgentsTitle}
      </button>
      <span className="breadcrumb-sep">/</span>
      <span className="breadcrumb-current">{ui ? t[ui.nameKey] : agentType}</span>
    </nav>
  );

  if (state === 'notFound' || state === 'failed') {
    return (
      <>
        {breadcrumbs}
        <section className="card">
          {state === 'notFound' ? <p className="muted">{t.agentTypeNotFound}</p> : <div className="error-banner">{t.agentTypeLoadFailed}</div>}
          <button className="btn btn-ghost" onClick={onBack}>
            {t.agentTypeBack}
          </button>
        </section>
      </>
    );
  }

  return (
    <div className="agent-type-page" dir="rtl">
      {breadcrumbs}
      <section className="card">
        <div className="card-title-row">
          <h2>
            {ui && <span className="admin-agent-cell-icon">{ui.icon}</span>} {ui ? t[ui.nameKey] : agentType}
          </h2>
          <span className="badge badge-neutral">
            {t.agentTypeIdLabel}:{' '}
            <span className="mono" dir="ltr">
              {agentType}
            </span>
          </span>
        </div>
        {ui && <p className="muted">{t[ui.descriptionKey]}</p>}
      </section>

      {/* The tabs (openspec `agent-type-model-settings`): the prompt as it is sent, and the models of this agent type. */}
      <div className="client-tabs" role="tablist" aria-label={ui ? t[ui.nameKey] : agentType}>
        {(['prompt', 'models'] as const).map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`client-tab ${tab === key ? 'active' : ''}`} onClick={() => onTab(key)}>
            {key === 'prompt' ? t.agentTypeTabPrompt : t.agentTypeTabModels}
          </button>
        ))}
      </div>

      {tab === 'models' && state === 'ready' && <AgentTypeModels agentType={agentType} />}

      {tab === 'prompt' && (
        <section className="card">
          <p className="muted" style={{ margin: 0 }}>
            {t.agentTypeIntro}
          </p>
        </section>
      )}

      {state === 'loading' && <p className="muted">{t.loading}</p>}

      {tab === 'prompt' && details && (
        <>
          <section className="card" data-part="variables">
            <h3 style={{ margin: 0 }}>{t.agentTypeVariablesTitle}</h3>
            <p className="muted agent-type-note">{details.variables.length > 0 ? t.agentTypeVariablesDesc : t.agentTypeVariablesNone}</p>
            {details.variables.map((variable) => (
              <div key={variable.name} className="agent-type-row">
                <mark className="llm-placeholder" dir="ltr">{`{{${variable.name}}}`}</mark>
                <p className="agent-type-note">{variable.meaning}</p>
              </div>
            ))}
          </section>

          {/* The request in send order: tools, then the system instructions, then the input. */}
          <div className="agent-type-group" data-part="tools">
            <GroupHead title={t.agentTypeToolsGroup} desc={t.agentTypeToolsGroupDesc} count={details.tools.length} />
            <FoldCard head={<h4>{t.agentTypeToolsTitle}</h4>}>
              {details.tools.map((tool) => (
                <div key={tool.name} className="agent-type-row">
                  <div className="agent-type-block-head">
                    <BlockName name={tool.name} />
                    {tool.terminal && <span className="badge badge-pending">{t.agentTypeToolTerminal}</span>}
                  </div>
                  {/* The description is the text the model receives, so it is shown as written. */}
                  <p className="muted agent-type-tool-desc">{tool.description}</p>
                  <SchemaBlock schema={tool.parameters} label={t.llmStageToolParams} />
                </div>
              ))}
            </FoldCard>
          </div>

          <div className="agent-type-group" data-part="system">
            <GroupHead title={t.agentTypeSystemGroup} desc={t.agentTypeSystemGroupDesc} count={details.systemBlocks.length} />
            {details.systemBlocks.map((block) => (
              <div key={block.key} className="agent-type-group">
                <FoldCard
                  head={
                    <>
                      <h4>{t.agentTypeBlockTitles[block.key] ?? block.key}</h4>
                      <BlockName name={block.key} />
                    </>
                  }
                  note={t.agentTypeBlockNotes[block.key]}
                  defaultOpen={block.key === 'template'}
                >
                  {block.key === 'template' ? (
                    <TemplateParts text={block.text} />
                  ) : (
                    <div className="llm-pane-wrap llm-pane-copy-left">
                      <CopyButton text={block.text} title={t.agentTypeCopyBlock} />
                      {/* Prompt text is markdown; the per-client {{variables}} stay visible and highlighted. */}
                      <MarkdownPane tone="system" text={block.text} highlightPlaceholders />
                    </div>
                  )}
                </FoldCard>
                {block.cacheMark && <CacheMark kind={block.cacheMark} num={markNums.get(`system:${block.key}`) ?? 0} />}
              </div>
            ))}
          </div>

          <div className="agent-type-group" data-part="input">
            <GroupHead title={t.agentTypeInputGroup} desc={t.agentTypeInputGroupDesc} count={details.inputBlocks.length} />
            {details.inputBlocks.map((block) => (
              <div key={block.name} className="agent-type-group">
                <section className="card" data-input-block={block.name}>
                  <div className="agent-type-block-head">
                    <BlockName name={block.name} />
                  </div>
                  <dl className="agent-type-facts">
                    <dt>{t.agentTypeBlockHolds}</dt>
                    <dd>{block.holds}</dd>
                    <dt>{t.agentTypeBlockWhen}</dt>
                    <dd>{block.presentWhen}</dd>
                    <dt>{t.agentTypeBlockChanges}</dt>
                    <dd>{t.agentTypeInputGroups[block.group] ?? block.group}</dd>
                  </dl>
                </section>
                {block.cacheMark && <CacheMark kind={block.cacheMark} num={markNums.get(`input:${block.name}`) ?? 0} />}
              </div>
            ))}
          </div>

          {/* Shown only for an agent type that asks intake questions in the chat. */}
          {details.questions.length > 0 && (
            <section className="card" data-part="questions">
              <h3 style={{ margin: 0 }}>
                {t.agentTypeQuestionsTitle} <span className="muted">· {details.questions.length}</span>
              </h3>
              <p className="muted agent-type-note">{t.agentTypeQuestionsDesc}</p>
              {details.questions.map((q) => (
                <div key={q.key} className="agent-type-row">
                  <div>{q.textHe}</div>
                  <div className="muted">
                    <span className="mono" dir="ltr">
                      {q.key}
                    </span>
                    {' · '}
                    {q.decides.length > 0 ? (
                      <>
                        {t.agentTypeQuestionDecides}{' '}
                        <span className="mono" dir="ltr">
                          {q.decides.join(', ')}
                        </span>
                      </>
                    ) : (
                      t.agentTypeQuestionDecidesNone
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}

          <section className="card" data-part="documents">
            <h3 style={{ margin: 0 }}>
              {t.agentTypeDocsTitle} <span className="muted">· {details.documentTypes.length}</span>
            </h3>
            <p className="muted agent-type-note">{t.agentTypeDocsDesc}</p>
            {details.documentTypes.map((type) => (
              <div key={type.key} className="agent-type-row agent-type-row-split">
                <span>{type.name}</span>
                <span className="muted mono" dir="ltr">
                  {type.key}
                </span>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
