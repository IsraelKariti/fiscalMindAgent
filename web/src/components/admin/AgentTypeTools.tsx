import { useEffect, useState } from 'react';
import { api, type AgentTypeDetails, type AgentTypeTool, type AgentTypeTools as AgentTypeToolsData } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { CopyLink, FoldCard, PlaceLabel } from './AdminAgentType';
import { Pane, SchemaBlock } from './AdminLlmStages';
import { checkHash, sectionHash, toolHash } from './route';

interface Props {
  agentType: string;
  /** The card the address names (`#/agents/<agentType>/tools/<toolName>`): opened, scrolled into view and marked. */
  toolName?: string;
  /** The agent type as the prompt tab shows it: the places that name a tool are labeled from it. */
  details: AgentTypeDetails;
}

/**
 * The open body of one tool card (openspec `admin-agent-type-page`, "A tool
 * card shows what the tool is"): the description and the parameters as the
 * model receives them, the code checks of the tool, and the places of the
 * instructions that name it. A part the tool does not have is not shown.
 */
function ToolBody({ agentType, tool, details }: { agentType: string; tool: AgentTypeTool; details: AgentTypeDetails }) {
  const { t } = useT();
  return (
    <>
      <div data-tool-description>
        <div className="agent-type-stage-label agent-type-function-first-label">{t.agentTypeToolDescription}</div>
        {/* The description is the text the model receives, so it is shown as written, left to right. */}
        <div className="llm-pane-wrap llm-pane-copy-right">
          <CopyButton text={tool.description} title={t.agentTypeToolCopyDescription} />
          <Pane tone="system" ltr>
            {tool.description}
          </Pane>
        </div>
      </div>

      <div className="agent-type-block-list" data-tool-parameters>
        <SchemaBlock schema={tool.parameters} label={t.llmStageToolParams} />
      </div>

      {tool.checks.length > 0 && (
        <div className="agent-type-block-list" data-tool-checks={tool.checks.length}>
          <div className="agent-type-stage-label agent-type-function-first-label">
            {t.agentTypeToolChecks}
            <span className="agent-type-count">{tool.checks.length}</span>
          </div>
          {/* One row per check; each leads to its card on the code checks tab. */}
          <div className="agent-type-tool-checks">
            {tool.checks.map((check) => (
              <a key={check.id} className="agent-type-place agent-type-tool-check" href={checkHash(agentType, check.id)} data-tool-check={check.id}>
                <span>{check.name}</span>
                <span className="mono muted" dir="ltr">
                  {check.id}
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {tool.places.length > 0 && (
        <div className="agent-type-block-list" data-tool-places={tool.places.length}>
          <div className="agent-type-stage-label agent-type-function-first-label">{t.agentTypeToolPlaces}</div>
          {/* Each place leads to itself on the prompt tab, named as the variables tab names it. */}
          <div className="agent-type-places">
            {tool.places.map((id) => (
              <a key={id} className="agent-type-place" href={sectionHash(agentType, id)} data-tool-place={id}>
                <PlaceLabel details={details} id={id} />
              </a>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The tools tab of the agent type screen (openspec `admin-agent-type-page`,
 * "The screen has a tools tab"): every tool the planner of this agent type
 * offers to the model, one card per tool, in the order the request carries
 * them. Every card has its own address. Served from the tool list the planner
 * sends and from the list of the code checks, so it cannot drift from the
 * request. Read-only.
 */
export function AgentTypeTools({ agentType, toolName, details }: Props) {
  const { t } = useT();
  const [data, setData] = useState<AgentTypeToolsData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setFailed(false);
    api
      .adminGetAgentTypeTools(agentType)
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

  // The card the address names: known once the tools are loaded. An address may name a tool by its shared name
  // (a link made before the agent type got names of its own): it opens the card of that tool.
  const linkedName = toolName ? data?.tools.find((tool) => tool.name === toolName || tool.sharedName === toolName)?.name : undefined;
  const known = linkedName !== undefined;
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
        <p className="muted agent-type-intro">{t.agentTypeToolsIntro}</p>
        {failed ? <div className="error-banner">{t.agentTypeToolsLoadFailed}</div> : <p className="muted">{t.loading}</p>}
      </>
    );
  }

  return (
    <>
      <p className="muted agent-type-intro">{t.agentTypeToolsIntro}</p>

      {toolName && !known && (
        <div className="error-banner" data-tool-not-found>
          {t.agentTypeToolNotFound}{' '}
          <span className="mono" dir="ltr">
            {toolName}
          </span>
        </div>
      )}

      <div className="agent-type-doc-list">
        {data.tools.map((tool) => (
          <div key={tool.name} data-tool-card={tool.name}>
            <FoldCard
              head={
                <>
                  <h4 className="mono agent-type-function-name" dir="ltr">
                    {tool.name}
                  </h4>
                  {tool.sharedName && (
                    <span className="muted mono agent-type-tool-shared" dir="ltr" title={t.agentTypeToolSharedName} data-tool-shared-name>
                      {tool.sharedName}
                    </span>
                  )}
                  {tool.terminal && (
                    <span className="badge badge-pending" data-tool-terminal>
                      {t.agentTypeToolTerminal}
                    </span>
                  )}
                  <CopyLink hash={toolHash(agentType, tool.name)} id={tool.name} />
                </>
              }
              note={tool.does}
              sectionId={tool.name}
              linked={tool.name === linkedName}
              openNow={tool.name === linkedName}
            >
              <ToolBody agentType={agentType} tool={tool} details={details} />
            </FoldCard>
          </div>
        ))}
      </div>
    </>
  );
}
