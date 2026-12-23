import { useEffect, useState } from 'react';
import { api, type AgentTypeFunction, type AgentTypeFunctions as AgentTypeFunctionsData } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { CopyLink, FoldCard } from './AdminAgentType';
import { ExamplePane } from './AgentTypeStages';
import { Pane } from './AdminLlmStages';
import { functionHash, stageHash } from './route';

interface Props {
  agentType: string;
  /** The card the address names (`#/agents/<agentType>/functions/<functionName>`): opened, scrolled into view and marked. */
  functionName?: string;
}

/**
 * The open body of one function card (openspec `admin-agent-type-page`, "The
 * screen has a functions tab"): who uses the function, what it reads, an
 * example of the value it returns for this agent type, and its code.
 */
function FunctionBody({ agentType, fn, exampleTaxYear }: { agentType: string; fn: AgentTypeFunction; exampleTaxYear: number }) {
  const { t } = useT();
  return (
    <>
      <div data-function-users>
        <div className="agent-type-stage-label agent-type-function-first-label">{t.agentTypeFunctionUsedBy}</div>
        <div className="agent-type-places">
          {fn.usedBy.map((user) => (
            <a key={`${user.purpose}.${user.variable}`} className="agent-type-place agent-type-function-user" href={stageHash(agentType, user.purpose)} data-function-user={`${user.purpose}.${user.variable}`}>
              <span>{user.stageName}</span>
              <mark className="llm-placeholder" dir="ltr">{`{{${user.variable}}}`}</mark>
            </a>
          ))}
        </div>
      </div>

      <div className="agent-type-block-list" data-function-reads>
        <div className="agent-type-stage-label agent-type-function-first-label">{t.agentTypeFunctionReads}</div>
        <ul className="agent-type-reads">
          {fn.reads.map((read) => (
            <li key={read.key} data-function-read={read.key}>
              {read.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="agent-type-block-list" data-function-example={fn.example === null ? 'empty' : 'value'}>
        <div className="agent-type-stage-label agent-type-function-first-label">{t.agentTypeFunctionExample}</div>
        {fn.example === null ? (
          <p className="muted agent-type-note">{t.agentTypeFunctionExampleNone}</p>
        ) : (
          <>
            <p className="muted agent-type-note">
              {t.agentTypeExamplesFrom} <span dir="ltr">{exampleTaxYear}</span>.
              {fn.exampleType && (
                <span data-function-example-type={fn.exampleType.key}>
                  {' '}
                  {t.agentTypeFunctionExampleType} {fn.exampleType.name}{' '}
                  <span className="mono" dir="ltr">
                    ({fn.exampleType.key})
                  </span>
                  .
                </span>
              )}
              {fn.random && <span data-example-random> {t.agentTypeExampleRandom}</span>}
            </p>
            <ExamplePane value={fn.example} />
          </>
        )}
      </div>

      <div className="agent-type-block-list" data-function-code>
        <div className="agent-type-stage-label agent-type-function-first-label">{t.agentTypeFunctionCode}</div>
        <p className="muted agent-type-note">
          {t.agentTypeFunctionFile}{' '}
          <span className="mono" dir="ltr" data-function-file>
            {fn.file}
          </span>
        </p>
        {/* The file of the function as it is written: left to right, fixed-width. */}
        <div className="llm-pane-wrap llm-pane-copy-right agent-type-code-pane">
          <CopyButton text={fn.code} title={t.agentTypeFunctionCopyCode} />
          <Pane tone="schema" ltr>
            {fn.code}
          </Pane>
        </div>
      </div>
    </>
  );
}

/**
 * The functions tab of the agent type screen (openspec `admin-agent-type-page`,
 * "The screen has a functions tab"): every function that builds the value of a
 * variable of a stage's instructions. One card per function a stage of this
 * agent type uses, in the order of the stages and of their variables. Every
 * card has its own address. Served from the list the stages tab reads and from
 * the files the requests call, so it cannot drift from the code. Read-only.
 */
export function AgentTypeFunctions({ agentType, functionName }: Props) {
  const { t } = useT();
  const [data, setData] = useState<AgentTypeFunctionsData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setFailed(false);
    api
      .adminGetAgentTypeFunctions(agentType)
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

  // The card the address names: known once the functions are loaded.
  const known = Boolean(functionName && data?.functions.some((fn) => fn.name === functionName));
  const linkedName = known ? functionName : undefined;
  // Scroll to it after the card has opened (its own effect runs first: children before parents).
  useEffect(() => {
    if (!linkedName) return;
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-section-id="${CSS.escape(linkedName)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [linkedName, data]);

  if (!data) {
    return (
      <>
        <p className="muted agent-type-intro">{t.agentTypeFunctionsIntro}</p>
        {failed ? <div className="error-banner">{t.agentTypeFunctionsLoadFailed}</div> : <p className="muted">{t.loading}</p>}
      </>
    );
  }

  return (
    <>
      <p className="muted agent-type-intro">{t.agentTypeFunctionsIntro}</p>

      {functionName && !known && (
        <div className="error-banner" data-function-not-found>
          {t.agentTypeFunctionNotFound}{' '}
          <span className="mono" dir="ltr">
            {functionName}
          </span>
        </div>
      )}

      <div className="agent-type-doc-list">
        {data.functions.map((fn) => (
          <div key={fn.name} data-function={fn.name}>
            <FoldCard
              head={
                <>
                  <h4 className="mono agent-type-function-name" dir="ltr">
                    {fn.name}
                  </h4>
                  <CopyLink hash={functionHash(agentType, fn.name)} id={fn.name} />
                </>
              }
              note={fn.note}
              sectionId={fn.name}
              linked={fn.name === linkedName}
              openNow={fn.name === linkedName}
            >
              <FunctionBody agentType={agentType} fn={fn} exampleTaxYear={data.exampleTaxYear} />
            </FoldCard>
          </div>
        ))}
      </div>
    </>
  );
}
