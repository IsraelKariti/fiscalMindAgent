import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, type AgentTypeDetails, type PlannerInputGroup } from '../../api';
import { getAgentUIIfKnown } from '../../agents/registry';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { MarkdownPane } from '../MarkdownPane';
import { SchemaBlock } from './AdminLlmStages';

interface Props {
  agentType: string;
  /** Back to the list of agent types. */
  onBack: () => void;
}

const GROUP_ORDER: PlannerInputGroup[] = ['fixed', 'earlier', 'stable', 'volatile', 'new'];

/** A card that opens and closes on its header. */
function FoldCard({ title, count, desc, defaultOpen, children }: { title: string; count?: number; desc?: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return (
    <section className="card llm-stage-card">
      <header className="llm-stage-head" onClick={() => setOpen((o) => !o)} role="button" tabIndex={0} aria-expanded={open} onKeyDown={(e) => e.key === 'Enter' && setOpen((o) => !o)}>
        <div>
          <h3 style={{ margin: 0 }}>
            <span className="mono">{open ? '▾' : '▸'} </span>
            {title}
            {count !== undefined && <span className="muted"> · {count}</span>}
          </h3>
          {desc && <div className="muted">{desc}</div>}
        </div>
      </header>
      {open && <div className="llm-stage-body">{children}</div>}
    </section>
  );
}

/** One block of the system instructions: title, note, and the full text when open. */
function SystemBlock({ index, block, defaultOpen }: { index: number; block: AgentTypeDetails['systemBlocks'][number]; defaultOpen: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="agent-type-block">
      <div className="llm-stage-label agent-type-block-head" onClick={() => setOpen((o) => !o)} role="button" tabIndex={0} aria-expanded={open} onKeyDown={(e) => e.key === 'Enter' && setOpen((o) => !o)}>
        <span className="mono">{open ? '▾' : '▸'} </span>
        {index}. {t.agentTypeBlockTitles[block.key] ?? block.key}
        <span className="muted mono agent-type-block-key" dir="ltr">
          {block.key}
        </span>
      </div>
      <p className="muted agent-type-block-note">{t.agentTypeBlockNotes[block.key] ?? ''}</p>
      {open && (
        <div className="llm-pane-wrap llm-pane-copy-left">
          <CopyButton text={block.text} title={t.agentTypeCopyBlock} />
          {/* Prompt text is markdown; the per-client {{placeholders}} stay visible and highlighted. */}
          <MarkdownPane tone="system" text={block.text} highlightPlaceholders />
        </div>
      )}
    </div>
  );
}

/**
 * One agent type as its planner sends it to the model (openspec
 * `admin-agent-type-page`): the system instructions block by block, the input
 * sections in order, the tools, the intake questions and the document types.
 * Served from the lists the planner itself reads, so it cannot drift from the
 * request. Read-only.
 */
export function AdminAgentType({ agentType, onBack }: Props) {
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

  let sectionNumber = 0;
  return (
    <div className="admin-page">
      {breadcrumbs}
      <section className="card">
        <div className="card-title-row">
          <h2>
            {ui && <span className="admin-agent-cell-icon">{ui.icon}</span>} {ui ? t[ui.nameKey] : agentType}
          </h2>
          <span className="badge badge-neutral mono" dir="ltr">
            {t.agentTypeIdLabel}: {agentType}
          </span>
        </div>
        {ui && <p className="muted">{t[ui.descriptionKey]}</p>}
        <p className="muted">{t.agentTypeIntro}</p>
      </section>

      {state === 'loading' && <p className="muted">{t.loading}</p>}

      {details && (
        <>
          <FoldCard title={t.agentTypeSystemTitle} count={details.systemBlocks.length} desc={t.agentTypeSystemDesc} defaultOpen>
            {details.placeholders.length > 0 && (
              <p className="muted">
                {t.agentTypePlaceholdersNote}{' '}
                {details.placeholders.map((p) => (
                  <mark key={p} className="llm-placeholder" dir="ltr" style={{ marginInlineEnd: 6 }}>
                    {`{{${p}}}`}
                  </mark>
                ))}
              </p>
            )}
            {details.systemBlocks.map((block, i) => (
              <SystemBlock key={block.key} index={i + 1} block={block} defaultOpen={block.key === 'template'} />
            ))}
          </FoldCard>

          <FoldCard title={t.agentTypeInputTitle} count={details.inputSections.length} desc={t.agentTypeInputDesc}>
            {GROUP_ORDER.map((group) => {
              const sections = details.inputSections.filter((s) => s.group === group);
              if (sections.length === 0) return null;
              return (
                <div key={group} className="agent-type-group">
                  <div className="llm-stage-label">{t.agentTypeInputGroups[group] ?? group}</div>
                  {sections.map((section) => {
                    sectionNumber += 1;
                    return (
                      <div key={section.name} className="agent-type-section" dir="ltr">
                        <div>
                          <span className="muted mono">{sectionNumber}. </span>
                          <span className="badge badge-neutral mono">{section.name}</span>
                        </div>
                        <div className="agent-type-section-text">{section.holds}</div>
                        <div className="agent-type-section-text muted">{section.presentWhen}</div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </FoldCard>

          <FoldCard title={t.agentTypeToolsTitle} count={details.tools.length} desc={t.agentTypeToolsDesc}>
            {details.tools.map((tool) => (
              <div key={tool.name} className="llm-stage-tool">
                <div dir="ltr" style={{ textAlign: 'left' }}>
                  <span className="badge badge-neutral mono">{tool.name}</span>
                  {tool.terminal && (
                    <span className="badge badge-pending" style={{ marginInlineStart: 6 }}>
                      {t.agentTypeToolTerminal}
                    </span>
                  )}
                  <span className="muted" style={{ marginInlineStart: 8 }}>
                    {tool.description}
                  </span>
                </div>
                <SchemaBlock schema={tool.parameters} label={t.llmStageToolParams} />
              </div>
            ))}
          </FoldCard>

          <FoldCard title={t.agentTypeQuestionsTitle} count={details.questions.length}>
            {details.questions.length === 0 ? (
              <p className="muted">{t.agentTypeQuestionsForm}</p>
            ) : (
              details.questions.map((q, i) => (
                <div key={q.key} className="agent-type-question">
                  <div>
                    <span className="muted mono">{i + 1}. </span>
                    <bdi>{q.textHe}</bdi>
                  </div>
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
              ))
            )}
          </FoldCard>

          <FoldCard title={t.agentTypeDocsTitle} count={details.documentTypes.length}>
            {details.documentTypes.map((type) => (
              <div key={type.key} className="agent-type-doc">
                <bdi>{type.name}</bdi>
                <span className="muted mono" dir="ltr">
                  {type.key}
                </span>
              </div>
            ))}
          </FoldCard>
        </>
      )}
    </div>
  );
}
