import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { api, type AgentTypeStage, type AgentTypeStages as AgentTypeStagesData } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { MarkdownPane } from '../MarkdownPane';
import { CopyLink, FoldCard } from './AdminAgentType';
import { Pane, SchemaBlock } from './AdminLlmStages';
import { routeHash, stageHash } from './route';
import { MODEL_LABELS } from './shared';

interface Props {
  agentType: string;
  /** The card the address names (`#/agents/<agentType>/stages/<stageKey>`): opened, scrolled into view and marked. */
  stageKey?: string;
}

type StageText = AgentTypeStage['texts'][number];

/** A text part of the user message as the code writes it: a `{{name}}` variable stays visible and highlighted. */
function withVariables(text: string): ReactNode[] {
  return text.split(/(\{\{\s*[a-z_]+\s*\}\})/g).map((piece, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="llm-placeholder" dir="ltr">
        {piece}
      </mark>
    ) : (
      piece
    ),
  );
}

/** A key as the code and the database write it. */
function Key({ value }: { value: string }) {
  return (
    <span className="badge badge-neutral mono" dir="ltr">
      {value}
    </span>
  );
}

/** A model as the admin picks it, with its provider. */
function ModelName({ model, provider }: { model: string; provider: string | null }) {
  return (
    <span dir="ltr">
      {MODEL_LABELS[model] ?? model}
      {provider ? ` (${provider})` : ''}
    </span>
  );
}

/** One instructions text of a stage, whole, with its copy control. */
function Instructions({ text }: { text: StageText }) {
  const { t } = useT();
  return (
    <div className="llm-pane-wrap llm-pane-copy-left" data-stage-instructions={text.id}>
      <CopyButton text={text.systemPrompt} title={t.agentTypeStageCopyInstructions} />
      {/* The text is what the model receives; the per-call {{variables}} stay visible and highlighted. */}
      <MarkdownPane tone="system" text={text.systemPrompt} highlightPlaceholders />
    </div>
  );
}

/** The build of the user message: its parts in send order. A part that is the file itself is a Hebrew mark, not text. */
function UserMessage({ text }: { text: StageText }) {
  const { t } = useT();
  if (text.query.length === 0) return null;
  return (
    <div data-stage-query={text.id}>
      <div className="agent-type-stage-label">{t.agentTypeStageQuery}</div>
      <Pane tone="input" ltr>
        {text.query.map((part, i) =>
          part.kind === 'binary' ? (
            <div key={i} className="llm-binary-part" dir="rtl" data-stage-file-part>
              [{t.agentTypeStageFilePart}]
            </div>
          ) : (
            <div key={i}>{withVariables(part.body)}</div>
          ),
        )}
      </Pane>
    </div>
  );
}

/** The variables of the instructions of one stage, each with its meaning. */
function Variables({ stage }: { stage: AgentTypeStage }) {
  const { t } = useT();
  if (stage.variables.length === 0) return null;
  return (
    <div className="agent-type-block-list" data-stage-variables>
      <div className="agent-type-parts-bar">
        <span className="agent-type-parts-title">
          {t.agentTypeStageVariables}
          <span className="agent-type-count">{stage.variables.length}</span>
        </span>
      </div>
      <dl className="agent-type-facts">
        {stage.variables.map((variable) => (
          <Fragment key={variable.name}>
            <dt data-variable={variable.name}>
              <mark className="llm-placeholder" dir="ltr">{`{{${variable.name}}}`}</mark>
            </dt>
            <dd>{variable.meaning}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

/**
 * The open body of one stage card (openspec `admin-agent-type-page`, "A stage
 * card shows what the stage sends"): when the stage runs, its code check, its
 * models, then its instructions, their variables, the user message and the
 * answer. A stage another tab already shows whole links there and shows no
 * copy. A part the stage does not have is left out.
 */
function StageBody({ agentType, stage }: { agentType: string; stage: AgentTypeStage }) {
  const { t } = useT();
  const single = stage.texts.length === 1 ? stage.texts[0] : undefined;
  return (
    <>
      <dl className="agent-type-facts">
        <dt>{t.agentTypeStageRunsWhen}</dt>
        <dd data-stage-runs-when>{stage.runsWhen}</dd>
        <dt>{t.agentTypeStageGate}</dt>
        <dd>
          <Key value={stage.gate} />
        </dd>
        <dt>{t.agentTypeStageTemperature}</dt>
        <dd>
          <span dir="ltr">{stage.temperature}</span>
        </dd>
        <dt>{t.agentTypeStageModel}</dt>
        <dd data-stage-model={stage.model}>
          <ModelName model={stage.model} provider={stage.provider} />
        </dd>
        <dt>{t.agentTypeStageBackup}</dt>
        <dd data-stage-backup={stage.backupModel ?? 'none'}>
          {stage.backupModel ? <ModelName model={stage.backupModel} provider={stage.backupProvider} /> : t.agentTypeStageBackupNone}{' '}
          <a className="agent-type-place" href={routeHash({ screen: 'agentType', agentType, tab: 'models' })} data-models-link>
            {t.agentTypeStageModelsLink}
          </a>
        </dd>
      </dl>

      {stage.shownOn ? (
        <div className="agent-type-block-list" data-stage-shown-on={stage.shownOn}>
          <div className="agent-type-parts-bar">
            <span className="agent-type-parts-title">{t.agentTypeStageInstructions}</span>
          </div>
          <p className="agent-type-stage-shown-on">
            {t.agentTypeStageShownOn[stage.shownOn]}{' '}
            <a
              className="agent-type-place"
              href={routeHash(stage.shownOn === 'prompt' ? { screen: 'agentType', agentType } : { screen: 'agentType', agentType, tab: stage.shownOn })}
              data-shown-on-link
            >
              {t.agentTypeStageShownOnLink[stage.shownOn]}
            </a>
          </p>
        </div>
      ) : (
        <>
          <div className="agent-type-block-list" data-stage-texts={stage.texts.length}>
            <div className="agent-type-parts-bar">
              <span className="agent-type-parts-title">
                {t.agentTypeStageInstructions}
                {!single && <span className="agent-type-count">{stage.texts.length}</span>}
              </span>
            </div>
            <p className="muted agent-type-note">{t.agentTypeStageInstructionsNote}</p>
            {single ? (
              <Instructions text={single} />
            ) : (
              // Several texts: each under its own title, with its own copy control and its own user message.
              stage.texts.map((text) => (
                <div key={text.id} data-stage-text={text.id}>
                  <div className="agent-type-stage-label">{text.title ?? text.id}</div>
                  <Instructions text={text} />
                  <UserMessage text={text} />
                </div>
              ))
            )}
          </div>
          <Variables stage={stage} />
          {single && <UserMessage text={single} />}
          {stage.schema && (
            <div data-stage-answer>
              <SchemaBlock schema={stage.schema} label={t.agentTypeStageAnswer} />
            </div>
          )}
        </>
      )}
    </>
  );
}

/**
 * The stages tab of the agent type screen (openspec `admin-agent-type-page`,
 * "The screen has a stages tab"): every kind of request this agent type sends
 * to a model. One card per stage the agent type runs, in the order of the
 * stage list. A card shows when the stage runs, its code check, the model it
 * runs on now, and what it sends: the instructions of this agent type, the
 * user message and the answer form. Every card has its own address. Served
 * from the stage list the call sites are described in, so it cannot drift from
 * the code. Read-only.
 */
export function AgentTypeStages({ agentType, stageKey }: Props) {
  const { t } = useT();
  const [data, setData] = useState<AgentTypeStagesData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setFailed(false);
    api
      .adminGetAgentTypeStages(agentType)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [agentType]);

  // The card the address names: known once the stages are loaded.
  const known = Boolean(stageKey && data?.stages.some((stage) => stage.purpose === stageKey));
  const linkedKey = known ? stageKey : undefined;
  // Scroll to it after the card has opened (its own effect runs first: children before parents).
  useEffect(() => {
    if (!linkedKey) return;
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-section-id="${CSS.escape(linkedKey)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [linkedKey, data]);

  if (!data) {
    return (
      <>
        <p className="muted agent-type-intro">{t.agentTypeStagesIntro}</p>
        {failed ? <div className="error-banner">{t.agentTypeStagesLoadFailed}</div> : <p className="muted">{t.loading}</p>}
      </>
    );
  }

  return (
    <>
      <p className="muted agent-type-intro">{t.agentTypeStagesIntro}</p>

      {stageKey && !known && (
        <div className="error-banner" data-stage-not-found>
          {t.agentTypeStageNotFound}{' '}
          <span className="mono" dir="ltr">
            {stageKey}
          </span>
        </div>
      )}

      <div className="agent-type-doc-list">
        {data.stages.map((stage) => (
          <div key={stage.purpose} data-stage={stage.purpose}>
            <FoldCard
              head={
                <>
                  <h4>{stage.name}</h4>
                  <Key value={stage.purpose} />
                  <CopyLink hash={stageHash(agentType, stage.purpose)} id={stage.purpose} />
                </>
              }
              note={stage.note}
              sectionId={stage.purpose}
              linked={stage.purpose === linkedKey}
              openNow={stage.purpose === linkedKey}
            >
              <StageBody agentType={agentType} stage={stage} />
            </FoldCard>
          </div>
        ))}
      </div>
    </>
  );
}
