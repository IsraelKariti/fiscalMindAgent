import { useEffect, useState, type ReactNode } from 'react';
import { api, type AgentTypeStage, type AgentTypeStages as AgentTypeStagesData } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { MarkdownPane } from '../MarkdownPane';
import { CopyLink, FoldCard } from './AdminAgentType';
import { Pane, SchemaBlock } from './AdminLlmStages';
import { checkHash, documentHash, functionHash, routeHash, stageHash } from './route';
import { MODEL_LABELS } from './shared';

interface Props {
  agentType: string;
  /** The card the address names (`#/agents/<agentType>/stages/<stageKey>`): opened, scrolled into view and marked. */
  stageKey?: string;
}

type StageText = AgentTypeStage['texts'][number];
type StageVariable = AgentTypeStage['variables'][number];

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

/**
 * An example value as the model receives it, with a copy control. A value with
 * Hebrew in it is read right to left, also when its first word is a key in
 * Latin letters; a value with no Hebrew (a key list, a code, a number) is read
 * left to right.
 */
export function ExamplePane({ value }: { value: string }) {
  const { t } = useT();
  const hebrew = /[\u0590-\u05FF]/.test(value);
  return (
    <div className="llm-pane-wrap llm-pane-copy-left agent-type-example-pane">
      <CopyButton text={value} title={t.agentTypeCopyExample} />
      <pre className="llm-pane llm-pane-input" dir={hebrew ? 'rtl' : 'ltr'} style={{ textAlign: hebrew ? 'right' : 'left' }}>
        {value}
      </pre>
    </div>
  );
}

/**
 * The example of one variable (openspec `admin-agent-type-page`, "A stage
 * variable shows an example value"): closed at first, opened on a click, with a
 * copy control. An empty value is a Hebrew line, not an empty block.
 */
function Example({ value, random, emptyNote }: { value: string | null; random?: boolean; emptyNote: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  if (value === null) {
    return (
      <p className="muted agent-type-stage-variable-example" data-variable-example="empty">
        {emptyNote}
      </p>
    );
  }
  return (
    <div className="agent-type-stage-variable-example" data-variable-example={open ? 'open' : 'closed'}>
      <button type="button" className="btn btn-ghost btn-small agent-type-example-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? t.agentTypeStageExampleHide : t.agentTypeStageExampleShow}
      </button>
      {random && (
        <span className="muted" data-example-random>
          {' '}
          {t.agentTypeExampleRandom}
        </span>
      )}
      {open && <ExamplePane value={value} />}
    </div>
  );
}

/**
 * The variables of the shown instructions, one small card each (openspec
 * `admin-agent-type-page`, "A stage variable shows where its value comes
 * from"): the variable, its meaning, where its value comes from, the function
 * that builds it as a link to its card on the functions tab, and an example.
 * The code of a function is on the functions tab only.
 */
function Variables({
  agentType,
  stage,
  variables,
  exampleOf,
  emptyNote,
}: {
  agentType: string;
  stage: AgentTypeStage;
  variables: StageVariable[];
  /** The example of a variable for the shown text; undefined = no shown text holds it. */
  exampleOf: (name: string) => string | null | undefined;
  emptyNote: string;
}) {
  const { t } = useT();
  if (variables.length === 0) return null;
  return (
    <div className="agent-type-parts agent-type-block-list" data-stage-variables>
      <div className="agent-type-parts-bar">
        <span className="agent-type-parts-title">
          {t.agentTypeStageVariables}
          <span className="agent-type-count">{variables.length}</span>
        </span>
      </div>
      <p className="muted agent-type-note agent-type-examples-note" data-stage-examples-note>
        {t.agentTypeExamplesFrom} <span dir="ltr">{stage.exampleTaxYear}</span>.
      </p>
      <div className="agent-type-parts-list">
        {variables.map((variable) => (
          <div key={variable.name} className="agent-type-part agent-type-part-plain agent-type-stage-variable" data-variable={variable.name}>
            <mark className="llm-placeholder agent-type-stage-variable-name" dir="ltr">{`{{${variable.name}}}`}</mark>
            <div className="agent-type-stage-variable-meaning">{variable.meaning}</div>
            <dl className="agent-type-facts agent-type-stage-variable-facts">
              <dt>{t.agentTypeStageVariableOrigin}</dt>
              <dd data-variable-origin>{variable.origin}</dd>
              {variable.fn && (
                <>
                  <dt>{t.agentTypeStageVariableFunction}</dt>
                  <dd>
                    <a className="agent-type-place mono" dir="ltr" href={functionHash(agentType, variable.fn)} data-variable-function={variable.fn}>
                      {variable.fn}
                    </a>
                  </dd>
                </>
              )}
            </dl>
            <Example value={exampleOf(variable.name) ?? null} random={variable.random} emptyNote={emptyNote} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The model facts every stage card opens with: when the stage runs, its code check, its temperature and its models. */
function StageFacts({ agentType, stage }: { agentType: string; stage: AgentTypeStage }) {
  const { t } = useT();
  return (
    <dl className="agent-type-facts">
      <dt>{t.agentTypeStageRunsWhen}</dt>
      <dd data-stage-runs-when>{stage.runsWhen}</dd>
      <dt>{t.agentTypeStageGate}</dt>
      <dd>
        {/* The key of the code check leads to the group of this stage on the code checks tab. */}
        <a className="agent-type-gate-link" href={checkHash(agentType, stage.purpose)} title={t.agentTypeStageGateLink} data-stage-gate-link={stage.purpose}>
          <Key value={stage.gate} />
        </a>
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
  );
}

/**
 * What the file check sends (openspec `admin-agent-type-page`, "The file check
 * card shows the instructions of a chosen document type"): the stage has one
 * instructions text per document type, so the card shows the text of one
 * chosen type at a time, with its variables, its examples and its answer form.
 * The choice is kept here, not in the address: the first type is chosen again
 * after a refresh.
 */
function ChosenTypeParts({ agentType, stage }: { agentType: string; stage: AgentTypeStage }) {
  const { t } = useT();
  const [chosenId, setChosenId] = useState(stage.texts[0]?.id);
  const chosen = stage.texts.find((text) => text.id === chosenId) ?? stage.texts[0];
  if (!chosen) return null;
  /** A document type by its Hebrew name; the shared instructions (the last text) have no title of their own. */
  const nameOf = (text: StageText) => text.title ?? t.agentTypeDocumentSharedName;
  return (
    <>
      <div className="agent-type-block-list" data-stage-texts={stage.texts.length} data-stage-chosen-type={chosen.id}>
        <div className="agent-type-parts-bar">
          <span className="agent-type-parts-title">{t.agentTypeStageInstructions}</span>
        </div>
        <p className="muted agent-type-note">{t.agentTypeStageDocumentTypeNote}</p>
        <label className="agent-type-type-picker">
          <span className="agent-type-type-picker-label">{t.agentTypeStageDocumentType}</span>
          <select className="input" value={chosen.id} onChange={(e) => setChosenId(e.target.value)} data-stage-type-picker>
            {stage.texts.map((text) => (
              <option key={text.id} value={text.id}>
                {`${nameOf(text)} (${text.id})`}
              </option>
            ))}
          </select>
          <a className="agent-type-place" href={documentHash(agentType, chosen.id)} data-document-type-link={chosen.id}>
            {t.agentTypeStageDocumentLink}
          </a>
        </label>
        {chosen.usesShared && (
          <p className="agent-type-doc-shared-note agent-type-uses-shared" data-stage-uses-shared>
            {t.agentTypeStageUsesShared}
          </p>
        )}
        <Instructions text={chosen} />
      </div>
      <Variables
        agentType={agentType}
        stage={stage}
        variables={stage.variables.filter((variable) => variable.name in chosen.examples)}
        exampleOf={(name) => chosen.examples[name]}
        emptyNote={t.agentTypeStageExampleEmptyForType}
      />
      <UserMessage text={chosen} />
      {chosen.schema && (
        // A new form per chosen type: the raw JSON switch starts closed again.
        <div data-stage-answer key={chosen.id}>
          <SchemaBlock schema={chosen.schema} label={t.agentTypeStageAnswer} />
        </div>
      )}
    </>
  );
}

/**
 * The open body of one stage card (openspec `admin-agent-type-page`, "A stage
 * card shows what the stage sends"): when the stage runs, its code check, its
 * models, then its instructions, their variables, the user message and the
 * answer. The planner, which the prompt tab already shows whole, links there
 * and shows no copy. A part the stage does not have is left out.
 */
function StageBody({ agentType, stage }: { agentType: string; stage: AgentTypeStage }) {
  const { t } = useT();
  const single = stage.texts.length === 1 ? stage.texts[0] : undefined;
  return (
    <>
      <StageFacts agentType={agentType} stage={stage} />

      {stage.shownOn ? (
        <div className="agent-type-block-list" data-stage-shown-on={stage.shownOn}>
          <div className="agent-type-parts-bar">
            <span className="agent-type-parts-title">{t.agentTypeStageInstructions}</span>
          </div>
          <p className="agent-type-stage-shown-on">
            {t.agentTypeStageShownOn[stage.shownOn]}{' '}
            <a className="agent-type-place" href={routeHash({ screen: 'agentType', agentType })} data-shown-on-link>
              {t.agentTypeStageShownOnLink[stage.shownOn]}
            </a>
          </p>
        </div>
      ) : stage.textChoice ? (
        <ChosenTypeParts agentType={agentType} stage={stage} />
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
          <Variables
            agentType={agentType}
            stage={stage}
            variables={stage.variables}
            // The example of the first text that holds the variable.
            exampleOf={(name) => stage.texts.find((text) => name in text.examples)?.examples[name]}
            emptyNote={t.agentTypeStageExampleEmpty}
          />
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
 * runs on now, and what it sends: the instructions of this agent type, their
 * variables with where each value comes from and an example, the user message
 * and the answer form. Every card has its own address. Served from the stage
 * list the call sites are described in, so it cannot drift from the code.
 * Read-only.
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
