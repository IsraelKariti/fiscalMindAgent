import { useEffect, useState } from 'react';
import { api, type AgentTypeCheck, type AgentTypeCheckGroup, type AgentTypeChecks as AgentTypeChecksData } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { chevron, CopyLink, FoldCard } from './AdminAgentType';
import { Pane } from './AdminLlmStages';
import { checkHash, stageHash, toolHash } from './route';

interface Props {
  agentType: string;
  /**
   * What the address names (`#/agents/<agentType>/checks/<id>`): the id of a
   * check (its group and its card open, the card scrolled into view and
   * marked), or the key of a stage (its group opens and is scrolled into view).
   */
  checkId?: string;
}

/** A name as the code writes it: a tool, a key. Left to right, fixed-width. */
function Code({ value }: { value: string }) {
  return (
    <span className="badge badge-neutral mono" dir="ltr">
      {value}
    </span>
  );
}

/**
 * The open body of one check card (openspec `admin-agent-type-page`, "A code
 * check card shows what the check does"): the tools the check applies to, what
 * happens when it fails, who reads the failure text, its name in the
 * conversation trace, and the file of the check as it is written. A part the
 * check does not have is not shown.
 */
function CheckBody({ agentType, check }: { agentType: string; check: AgentTypeCheck }) {
  const { t } = useT();
  const neverFails = check.outcome.key === 'info_only';
  const otherTraceKey = check.traceKey !== null && check.traceKey !== check.id;
  return (
    <>
      <dl className="agent-type-facts">
        {check.tools.length > 0 && (
          <>
            <dt>{t.agentTypeCheckTools}</dt>
            <dd className="agent-type-check-tools" data-check-tools>
              {/* Each tool leads to its card on the tools tab. */}
              {check.tools.map((tool) => (
                <a key={tool} className="agent-type-gate-link" href={toolHash(agentType, tool)} data-check-tool-link={tool}>
                  <Code value={tool} />
                </a>
              ))}
            </dd>
          </>
        )}
        <dt>{t.agentTypeCheckOutcome}</dt>
        <dd data-check-outcome={check.outcome.key}>{check.outcome.label}</dd>
        {!neverFails && (
          <>
            <dt>{t.agentTypeCheckReader}</dt>
            <dd data-check-reader={check.reader.key}>{check.reader.label}</dd>
          </>
        )}
        {otherTraceKey && (
          <>
            <dt>{t.agentTypeCheckTraceKey}</dt>
            <dd data-check-trace-key>
              <Code value={check.traceKey!} />
            </dd>
          </>
        )}
      </dl>

      <div className="agent-type-block-list" data-check-code>
        <div className="agent-type-stage-label">{t.agentTypeCheckCode}</div>
        <p className="muted agent-type-note">
          {t.agentTypeCheckFile}{' '}
          <span className="mono" dir="ltr" data-check-file>
            {check.file}
          </span>
        </p>
        {/* The file of the check as it is written: left to right, fixed-width. */}
        <div className="llm-pane-wrap llm-pane-copy-right agent-type-code-pane">
          <CopyButton text={check.code} title={t.agentTypeCheckCopyCode} />
          <Pane tone="schema" ltr>
            {check.code}
          </Pane>
        </div>
      </div>
    </>
  );
}

/**
 * The checks of one stage: a header that opens and closes the group (the name
 * of the stage is a link to its card on the stages tab), and one card per
 * check. The planner group has a tool picker that narrows the cards to the
 * checks of one tool; the choice is not part of the address.
 */
function CheckGroup({ agentType, group, openNow, linked, linkedCheck }: { agentType: string; group: AgentTypeCheckGroup; openNow: boolean; linked: boolean; linkedCheck?: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(openNow);
  const [tool, setTool] = useState('');
  const toggle = () => setOpen((o) => !o);
  useEffect(() => {
    if (openNow) setOpen(true);
  }, [openNow]);
  // The address names a check: every tool is shown, so the card is there.
  useEffect(() => {
    if (linkedCheck) setTool('');
  }, [linkedCheck]);
  const shown = tool === '' ? group.checks : group.checks.filter((check) => check.tools.includes(tool));
  return (
    <section className={`agent-type-group ${open ? 'open' : ''}`} data-check-group={group.stage}>
      <div
        className={`agent-type-group-head agent-type-group-toggle ${linked ? 'agent-type-linked' : ''}`}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        data-section-id={group.stage}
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
            {/* The name of the stage leads to its card on the stages tab; its clicks and keys do not open or close the group. */}
            <a
              className="agent-type-check-stage"
              href={stageHash(agentType, group.stage)}
              title={t.agentTypeCheckStageLink}
              data-check-stage-link={group.stage}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {group.stageName}
            </a>
            <span className="agent-type-count">{group.checks.length}</span>
          </h3>
          <p className="muted">
            {t.agentTypeCheckGate}{' '}
            <span className="mono" dir="ltr" data-check-gate>
              {group.gate}
            </span>
          </p>
        </div>
      </div>
      {open && (
        <div className="agent-type-group-body">
          {group.tools.length > 0 && (
            <label className="agent-type-type-picker agent-type-check-picker">
              <span className="agent-type-type-picker-label">{t.agentTypeCheckToolPicker}</span>
              <select className="input" dir="ltr" value={tool} onChange={(e) => setTool(e.target.value)} data-check-tool-picker>
                <option value="">{t.agentTypeCheckAllTools}</option>
                {group.tools.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {shown.map((check) => (
            <div key={check.id} data-check={check.id}>
              <FoldCard
                head={
                  <>
                    <h4>{check.name}</h4>
                    <Code value={check.id} />
                    <CopyLink hash={checkHash(agentType, check.id)} id={check.id} />
                  </>
                }
                note={check.checks}
                sectionId={check.id}
                linked={check.id === linkedCheck}
                openNow={check.id === linkedCheck}
              >
                <CheckBody agentType={agentType} check={check} />
              </FoldCard>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * The code checks tab of the agent type screen (openspec
 * `admin-agent-type-page`, "The screen has a code checks tab"): every rule the
 * code applies to an answer of a model before anything uses it. One group per
 * stage this agent type runs, closed at first, and one card per check with the
 * file of the check. Served from the list the checks are named in and from the
 * files the checks run from, so it cannot drift from the code. Read-only.
 */
export function AgentTypeChecks({ agentType, checkId }: Props) {
  const { t } = useT();
  const [data, setData] = useState<AgentTypeChecksData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setFailed(false);
    api
      .adminGetAgentTypeChecks(agentType)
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

  // What the address names: a check (with its group), or a group. Known once the checks are loaded.
  const groupOfCheck = checkId ? data?.groups.find((group) => group.checks.some((check) => check.id === checkId)) : undefined;
  const linkedGroup = checkId && !groupOfCheck ? data?.groups.find((group) => group.stage === checkId) : undefined;
  const linkedCheck = groupOfCheck ? checkId : undefined;
  const target = linkedCheck ?? linkedGroup?.stage;
  // Scroll to it after its group and its card have opened (their own effects run first: children before parents).
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-section-id="${CSS.escape(target)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [target, data]);

  if (!data) {
    return (
      <>
        <p className="muted agent-type-intro">{t.agentTypeChecksIntro}</p>
        {failed ? <div className="error-banner">{t.agentTypeChecksLoadFailed}</div> : <p className="muted">{t.loading}</p>}
      </>
    );
  }

  return (
    <>
      <p className="muted agent-type-intro">{t.agentTypeChecksIntro}</p>

      {checkId && !target && (
        <div className="error-banner" data-check-not-found>
          {t.agentTypeCheckNotFound}{' '}
          <span className="mono" dir="ltr">
            {checkId}
          </span>
        </div>
      )}

      {data.groups.map((group) => (
        <CheckGroup
          key={group.stage}
          agentType={agentType}
          group={group}
          openNow={group === groupOfCheck || group === linkedGroup}
          linked={group === linkedGroup}
          linkedCheck={group === groupOfCheck ? linkedCheck : undefined}
        />
      ))}
    </>
  );
}
