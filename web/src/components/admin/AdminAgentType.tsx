import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, type AgentTypeDetails, type AgentTypeSection, type AgentTypeVariable, type CacheMarkKind } from '../../api';
import { getAgentUIIfKnown } from '../../agents/registry';
import { adminAgentTypeName } from '../../agents/groups';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { MarkdownPane } from '../MarkdownPane';
import { SchemaBlock } from './AdminLlmStages';
import { AgentTypeDocuments } from './AgentTypeDocuments';
import { AgentTypeChecks } from './AgentTypeChecks';
import { AgentTypeJudge } from './AgentTypeJudge';
import { AgentTypeFunctions } from './AgentTypeFunctions';
import { AgentTypeForms } from './AgentTypeForms';
import { AgentTypeModels } from './AgentTypeModels';
import { AgentTypeStages } from './AgentTypeStages';
import { AgentTypeTools } from './AgentTypeTools';
import { AGENT_TYPE_TABS, sectionHash, toolHash, type AgentTypeTab } from './route';

interface Props {
  agentType: string;
  /** The open tab; it is part of the address (openspec `admin-agent-type-page`, "The screen has tabs"). */
  tab: AgentTypeTab;
  onTab: (tab: AgentTypeTab) => void;
  /**
   * The section the address names (`#/agents/<agentType>/prompt/<section>`), or the input block with that id: opened, scrolled into view and marked.
   * On the tools tab it is the name of the tool the address names (`#/agents/<agentType>/tools/<toolName>`).
   * On the documents tab it is the key of the document type the address names (`#/agents/<agentType>/documents/<typeKey>`).
   * On the stages tab it is the key of the stage the address names (`#/agents/<agentType>/stages/<stageKey>`).
   * On the functions tab it is the name of the function the address names (`#/agents/<agentType>/functions/<functionName>`).
   */
  section?: string;
  /** Back to the list of agent types. */
  onBack: () => void;
}

/** The title and the one-line note that open a part of the request (tools, system instructions, input). */
function GroupHead({ title, desc, count }: { title: string; desc: string; count?: number }) {
  return (
    <div className="agent-type-group-head">
      <h3>
        {title}
        {count !== undefined && count > 0 && <span className="agent-type-count">{count}</span>}
      </h3>
      <p className="muted">{desc}</p>
    </div>
  );
}

/** The open/closed sign of a card or a row: points to the side when closed, down when open. */
export const chevron = (
  <svg className="agent-type-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

/**
 * One part of the request (the tools, the system instructions, the input): its
 * title bar and its blocks. A click anywhere on the title bar closes and opens
 * the part; a closed part shows its title bar only. Closed when the screen
 * loads, so the three parts are seen together; opened when the address names a
 * section inside it.
 */
function PartGroup({ part, title, desc, count, openNow, children }: { part: string; title: string; desc: string; count: number; openNow?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(Boolean(openNow));
  const toggle = () => setOpen((o) => !o);
  useEffect(() => {
    if (openNow) setOpen(true);
  }, [openNow]);
  return (
    <section className={`agent-type-group ${open ? 'open' : ''}`} data-part={part}>
      <div
        className="agent-type-group-head agent-type-group-toggle"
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
        {chevron}
        <div className="agent-type-group-text">
          <h3>
            {title}
            {count > 0 && <span className="agent-type-count">{count}</span>}
          </h3>
          <p className="muted">{desc}</p>
        </div>
      </div>
      {open && <div className="agent-type-group-body">{children}</div>}
    </section>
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
 * The one card of a block, in all three parts of the request (a tool, a block
 * of the system instructions, a block of the input): it opens and closes on a
 * click on its top (name and note), with no separate button. A click inside
 * the open body does not close it, so the text can be selected.
 */
export function FoldCard({
  head,
  note,
  defaultOpen,
  sectionId,
  inputBlock,
  linked,
  openNow,
  children,
}: {
  head: ReactNode;
  note?: string;
  defaultOpen?: boolean;
  /** The id of the one section this card is; a link to it lands here. */
  sectionId?: string;
  /** The name of the input block this card is, as the request writes it. */
  inputBlock?: string;
  /** The address names this card's section: it is marked. */
  linked?: boolean;
  /** The address names this card's section, or a part inside it: the card opens. */
  openNow?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const toggle = () => setOpen((o) => !o);
  useEffect(() => {
    if (openNow) setOpen(true);
  }, [openNow]);
  return (
    <section className={`card agent-type-fold ${open ? 'open' : ''} ${linked ? 'agent-type-linked' : ''}`} data-section-id={sectionId} data-input-block={inputBlock}>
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
        {chevron}
        <div className="agent-type-fold-text">
          <div className="agent-type-block-head">{head}</div>
          {note && <p className="muted agent-type-note">{note}</p>}
        </div>
      </div>
      {open && <div className="agent-type-fold-body">{children}</div>}
    </section>
  );
}

const linkIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" />
    <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" />
  </svg>
);

/**
 * The copy-link control of one section (openspec `admin-agent-type-page`,
 * "Every section has its own address"): copies the full address of the section.
 * It sits on the top of a row that opens on a click, so its own clicks and keys
 * stop here: the row does not open or close.
 */
function SectionLink({ agentType, sectionId }: { agentType: string; sectionId: string }) {
  return <CopyLink hash={sectionHash(agentType, sectionId)} id={sectionId} />;
}

/** The copy-link control of any card or row that has its own address: `hash` is that address, `id` names the item it belongs to. */
export function CopyLink({ hash, id }: { hash: string; id: string }) {
  const { t } = useT();
  const address = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
  return (
    <span className="agent-type-section-link" data-section-link={id} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <CopyButton text={address} title={t.agentTypeCopyLink} icon={linkIcon} />
    </span>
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
 * A place of the request as the screen names it: a part title of the template,
 * the title of another block of the system instructions, or the name of an
 * input block as the request writes it. `id` is the id of the place, which is
 * also its address on the prompt tab. Used by the variables tab and the tools tab.
 */
export function PlaceLabel({ details, id }: { details: AgentTypeDetails; id: string }) {
  const { t } = useT();
  for (const block of details.systemBlocks) {
    const section = block.sections.find((s) => s.id === id);
    if (section) return block.key === 'template' ? <PartTitle title={section.title || t.agentTypePartOpening} /> : <>{t.agentTypeBlockTitles[block.key] ?? id}</>;
  }
  const inputBlock = details.inputBlocks.find((block) => block.id === id);
  return <span dir="ltr">{inputBlock?.name ?? id}</span>;
}

/**
 * The prompt template shown as its parts (openspec `admin-agent-type-page`,
 * "The template block is shown as parts"): one row per part, closed until
 * clicked, with one control that opens or closes them all. A part is one
 * backend file (`prompt/<id>.md` of the agent type); the planner still sends
 * the template as one text. The part the address names is opened and marked.
 */
function TemplateParts({ agentType, text, parts, linkedId }: { agentType: string; text: string; parts: AgentTypeSection[]; linkedId?: string }) {
  const { t } = useT();
  // A template of one part is shown open, as the whole text was before.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(parts.length === 1 ? parts.map((p) => p.id) : []));
  const allOpen = parts.length > 0 && open.size === parts.length;
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  useEffect(() => {
    if (linkedId && parts.some((p) => p.id === linkedId)) setOpen((current) => new Set(current).add(linkedId));
  }, [linkedId, parts]);
  return (
    <div className="agent-type-parts" data-template-parts={parts.length}>
      <div className="agent-type-parts-bar">
        <span className="agent-type-parts-title">
          {t.agentTypePartsTitle}
          <span className="agent-type-count">{parts.length}</span>
        </span>
        <button type="button" className="btn btn-ghost" data-parts-toggle-all onClick={() => setOpen(new Set(allOpen ? [] : parts.map((p) => p.id)))}>
          {allOpen ? t.agentTypePartsCloseAll : t.agentTypePartsOpenAll}
        </button>
        <CopyButton text={text} label={t.agentTypeCopyBlock} />
      </div>
      <div className="agent-type-parts-list">
        {parts.map((part) => {
          const isOpen = open.has(part.id);
          return (
            <div key={part.id} className={`agent-type-part ${isOpen ? 'open' : ''} ${part.id === linkedId ? 'agent-type-linked' : ''}`} data-template-part={part.id} data-section-id={part.id}>
              <div
                className="agent-type-part-top"
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                onClick={() => toggle(part.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggle(part.id);
                  }
                }}
              >
                {chevron}
                <PartTitle title={part.title || t.agentTypePartOpening} />
                <SectionLink agentType={agentType} sectionId={part.id} />
              </div>
              {isOpen && (
                <div className="agent-type-part-body">
                  <div className="llm-pane-wrap llm-pane-copy-left">
                    <CopyButton text={part.text} title={t.agentTypeCopyPart} />
                    {/* The part text as its file writes it; the per-client {{variables}} stay visible and highlighted. */}
                    <MarkdownPane tone="system" text={part.text} highlightPlaceholders />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The variables tab (openspec `admin-agent-type-page`, "The screen has a
 * variables tab"): the `{{name}}` variables of the fixed texts, one card each,
 * in two groups — those of the system instructions, then those of the input blocks.
 * A card shows the variable, its meaning, when its value changes, and the
 * places that hold it; each place is a link that opens it on the prompt tab.
 * The list is not sent to the model. Read-only.
 */
function VariablesTab({ agentType, details }: { agentType: string; details: AgentTypeDetails }) {
  const { t } = useT();
  const card = (variable: AgentTypeVariable) => (
    <section key={variable.name} className="card agent-type-variable" data-variable={variable.name}>
      <mark className="llm-placeholder agent-type-variable-name" dir="ltr">{`{{${variable.name}}}`}</mark>
      <p className="agent-type-variable-meaning">{variable.meaning}</p>
      <dl className="agent-type-facts">
        <dt>{t.agentTypeVariableChanges}</dt>
        <dd>{variable.changes}</dd>
        <dt>{t.agentTypeVariablePlaces}</dt>
        <dd className="agent-type-places">
          {variable.places.map((id) => (
            <a key={id} className="agent-type-place" href={sectionHash(agentType, id)} data-variable-place={id}>
              <PlaceLabel details={details} id={id} />
            </a>
          ))}
        </dd>
        {variable.values && (
          <>
            <dt>{t.agentTypeVariableValues}</dt>
            {/* The texts are what the model receives, so each is shown as written, in its own direction. */}
            <dd className="agent-type-values" data-variable-values={variable.values.length}>
              {variable.values.map((value) => (
                <div key={value} className="agent-type-value" dir="auto">
                  {value}
                </div>
              ))}
            </dd>
          </>
        )}
      </dl>
    </section>
  );
  return (
    <>
      {(['system', 'input'] as const).map((group) => {
        const list = details.variables.filter((variable) => variable.group === group);
        return (
          <section key={group} className="agent-type-group" data-part={`variables-${group}`}>
            <GroupHead title={t.agentTypeVariableGroups[group] ?? group} desc={list.length > 0 ? (t.agentTypeVariableGroupDescs[group] ?? '') : t.agentTypeVariablesNone} count={list.length} />
            {list.length > 0 && <div className="agent-type-group-body">{list.map(card)}</div>}
          </section>
        );
      })}
    </>
  );
}

/**
 * One agent type as its planner sends it to the model (openspec
 * `admin-agent-type-page`): on the prompt tab every block in the order of the
 * request — the tools, the system instructions, the input — each in its own
 * card, with the cache marks between them. Three levels that look different:
 * a part of the request (a title bar and a color), a block (one card, the same
 * in every part), a section inside a block (a row). The intake questions and
 * the document types are rows inside the input block that carries them, so
 * nothing follows the last block of the input. The variables, the document types, the LLM stages and the models have their own tabs. Served
 * from the lists the planner itself reads, so it cannot drift from the
 * request. Read-only; Hebrew except for the block names and the texts the
 * model itself receives.
 */
export function AdminAgentType({ agentType, tab, onTab, section, onBack }: Props) {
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

  // The section the address names: known once the details are loaded.
  // An input block whose wording is a text file (RUN CONTEXT) shares the address space of the sections.
  const sectionKnown = Boolean(
    section && (details?.systemBlocks.some((block) => block.sections.some((s) => s.id === section)) || details?.inputBlocks.some((block) => block.id === section)),
  );
  const linkedId = sectionKnown ? section : undefined;
  // Scroll to it after the cards have opened it (their own effects run first: children before parents).
  useEffect(() => {
    if (!linkedId || tab !== 'prompt') return;
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-section-id="${CSS.escape(linkedId)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [linkedId, tab, details]);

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
      <span className="breadcrumb-current">{ui ? adminAgentTypeName(ui, t) : agentType}</span>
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
            {ui && <span className="admin-agent-cell-icon">{ui.icon}</span>} {ui ? adminAgentTypeName(ui, t) : agentType}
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

      {/* The tabs: the prompt as it is sent, the variables of its fixed texts, the tools of its planner, its document types, its LLM stages, the functions that build the values of the stage variables, the models of this agent type, and the WhatsApp forms of its questions when it has any. */}
      <div className="client-tabs" role="tablist" aria-label={ui ? adminAgentTypeName(ui, t) : agentType}>
        {AGENT_TYPE_TABS.filter((key) => key !== 'forms' || details?.hasQuestionForms || tab === 'forms').map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`client-tab ${tab === key ? 'active' : ''}`} onClick={() => onTab(key)}>
            {t.agentTypeTabs[key]}
          </button>
        ))}
      </div>

      {tab === 'tools' && state === 'ready' && details && <AgentTypeTools agentType={agentType} toolName={section} details={details} />}
      {tab === 'documents' && state === 'ready' && <AgentTypeDocuments agentType={agentType} typeKey={section} />}
      {tab === 'stages' && state === 'ready' && <AgentTypeStages agentType={agentType} stageKey={section} />}
      {tab === 'checks' && state === 'ready' && <AgentTypeChecks agentType={agentType} checkId={section} />}
      {tab === 'judge' && state === 'ready' && <AgentTypeJudge agentType={agentType} judgmentKey={section} />}
      {tab === 'functions' && state === 'ready' && <AgentTypeFunctions agentType={agentType} functionName={section} />}
      {tab === 'models' && state === 'ready' && <AgentTypeModels agentType={agentType} />}
      {tab === 'forms' && state === 'ready' && <AgentTypeForms agentType={agentType} />}

      {tab === 'prompt' && <p className="muted agent-type-intro">{t.agentTypeIntro}</p>}
      {tab === 'variables' && <p className="muted agent-type-intro">{t.agentTypeVariablesIntro}</p>}

      {state === 'loading' && <p className="muted">{t.loading}</p>}

      {tab === 'prompt' && details && section && !sectionKnown && (
        <div className="error-banner" data-section-not-found>
          {t.agentTypeSectionNotFound}{' '}
          <span className="mono" dir="ltr">
            {section}
          </span>
        </div>
      )}

      {tab === 'variables' && details && <VariablesTab agentType={agentType} details={details} />}

      {tab === 'prompt' && details && (
        <>
          {/* The request in send order: tools, then the system instructions, then the input. */}
          <PartGroup part="tools" title={t.agentTypeToolsGroup} desc={t.agentTypeToolsGroupDesc} count={details.tools.length}>
              {details.tools.map((tool) => (
                <div key={tool.name} className="agent-type-block-wrap" data-tool={tool.name}>
                  <FoldCard
                    head={
                      <>
                        <BlockName name={tool.name} />
                        {tool.terminal && <span className="badge badge-pending">{t.agentTypeToolTerminal}</span>}
                      </>
                    }
                  >
                    {/* The description is the text the model receives, so it is shown as written. */}
                    <p className="muted agent-type-tool-desc">{tool.description}</p>
                    <SchemaBlock schema={tool.parameters} label={t.llmStageToolParams} />
                    {/* The card of this tool on the tools tab: what it does, its code checks and the places that name it. */}
                    <p className="agent-type-tool-card-link">
                      <a href={toolHash(agentType, tool.name)} data-tool-card-link={tool.name}>
                        {t.agentTypeToolCardLink}
                      </a>
                    </p>
                  </FoldCard>
                </div>
              ))}
          </PartGroup>

          <PartGroup
            part="system"
            title={t.agentTypeSystemGroup}
            desc={t.agentTypeSystemGroupDesc}
            count={details.systemBlocks.length}
            openNow={Boolean(linkedId) && details.systemBlocks.some((block) => block.sections.some((sec) => sec.id === linkedId))}
          >
              {details.systemBlocks.map((block) => (
                <div key={block.key} className="agent-type-block-wrap">
                  <FoldCard
                    head={
                      <>
                        <h4>{t.agentTypeBlockTitles[block.key] ?? block.key}</h4>
                        <BlockName name={block.key} />
                        {/* A block of one section is linked as a whole; the template's parts carry their own links. */}
                        {block.key !== 'template' && block.sections[0] && <SectionLink agentType={agentType} sectionId={block.sections[0].id} />}
                      </>
                    }
                    note={t.agentTypeBlockNotes[block.key]}
                    defaultOpen={block.key === 'template'}
                    sectionId={block.key === 'template' ? undefined : block.sections[0]?.id}
                    linked={block.key !== 'template' && block.sections[0]?.id === linkedId}
                    openNow={Boolean(linkedId) && block.sections.some((s) => s.id === linkedId)}
                  >
                    {block.key === 'template' ? (
                      <TemplateParts agentType={agentType} text={block.text} parts={block.sections} linkedId={linkedId} />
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
          </PartGroup>

          <PartGroup
            part="input"
            title={t.agentTypeInputGroup}
            desc={t.agentTypeInputGroupDesc}
            count={details.inputBlocks.length}
            openNow={Boolean(linkedId) && details.inputBlocks.some((block) => block.id === linkedId)}
          >
              {details.inputBlocks.map((block) => (
                <div key={block.name} className="agent-type-block-wrap">
                  <FoldCard
                    head={
                      <>
                        <BlockName name={block.name} />
                        {block.oneBlockPer === 'message' && (
                          <span className="badge agent-type-split-badge" data-block-split="message">
                            {t.agentTypeBlockPerMessage}
                          </span>
                        )}
                        {block.id && <SectionLink agentType={agentType} sectionId={block.id} />}
                      </>
                    }
                    note={block.holds}
                    sectionId={block.id}
                    inputBlock={block.name}
                    linked={Boolean(block.id) && block.id === linkedId}
                    openNow={Boolean(block.id) && block.id === linkedId}
                  >
                    <dl className="agent-type-facts">
                      <dt>{t.agentTypeBlockWhen}</dt>
                      <dd>{block.presentWhen}</dd>
                      {block.oneBlockPer === 'message' && (
                        <>
                          <dt>{t.agentTypeBlockSplit}</dt>
                          <dd>{t.agentTypeBlockSplitMessage}</dd>
                        </>
                      )}
                      <dt>{t.agentTypeBlockChanges}</dt>
                      <dd>{t.agentTypeInputGroups[block.group] ?? block.group}</dd>
                    </dl>
                    {/* A block whose wording is a text file (RUN CONTEXT): the text as the file writes it, the {{variables}} unfilled and highlighted. */}
                    {block.text !== undefined && (
                      <div className="agent-type-block-text" data-input-block-text>
                        <p className="muted agent-type-note">{t.agentTypeBlockTextNote}</p>
                        <div className="llm-pane-wrap llm-pane-copy-left">
                          <CopyButton text={block.text} title={t.agentTypeCopyBlock} />
                          <MarkdownPane tone="system" text={block.text} highlightPlaceholders />
                        </div>
                      </div>
                    )}
                    {/* The list this block carries in the request: one row per item, the same row as a part of the template. */}
                    {block.list === 'questions' && details.questions.length > 0 && (
                      <div className="agent-type-parts agent-type-block-list" data-block-list="questions">
                        <div className="agent-type-parts-bar">
                          <span className="agent-type-parts-title">
                            {t.agentTypeQuestionsTitle}
                            <span className="agent-type-count">{details.questions.length}</span>
                          </span>
                        </div>
                        <div className="agent-type-parts-list">
                          {details.questions.map((q) => (
                            <div key={q.key} className="agent-type-part agent-type-part-plain" data-question={q.key}>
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
                        </div>
                      </div>
                    )}
                    {block.list === 'documentTypes' && (
                      <div className="agent-type-parts agent-type-block-list" data-block-list="documentTypes">
                        <div className="agent-type-parts-bar">
                          <span className="agent-type-parts-title">
                            {t.agentTypeDocsTitle}
                            <span className="agent-type-count">{details.documentTypes.length}</span>
                          </span>
                        </div>
                        <div className="agent-type-parts-list">
                          {details.documentTypes.map((type) => (
                            <div key={type.key} className="agent-type-part agent-type-part-plain agent-type-part-split" data-document-type={type.key}>
                              <span>{type.name}</span>
                              <span className="muted mono" dir="ltr">
                                {type.key}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </FoldCard>
                  {block.cacheMark && <CacheMark kind={block.cacheMark} num={markNums.get(`input:${block.name}`) ?? 0} />}
                </div>
              ))}
          </PartGroup>
        </>
      )}
    </div>
  );
}
