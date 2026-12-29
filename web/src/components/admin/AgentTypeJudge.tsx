import { useEffect, useRef, useState } from 'react';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { api, type AgentTypeJudge as AgentTypeJudgeData, type JudgeMode } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { CopyLink, FoldCard } from './AdminAgentType';
import { Pane } from './AdminLlmStages';
import { checkHash, judgmentHash, routeHash, stageHash } from './route';
import { MODEL_LABELS } from './shared';

interface Props {
  agentType: string;
  /** What the address names (`#/agents/<agentType>/judge/<key>`): the key of a judgment. Its card opens, is scrolled into view and is marked. */
  judgmentKey?: string;
}

const STAGE = 'message_judge';

/** A name as the code writes it: a key, a model. Left to right, fixed-width. */
function Code({ value }: { value: string }) {
  return (
    <span className="badge badge-neutral mono" dir="ltr">
      {value}
    </span>
  );
}

/**
 * The judge tab of the agent type screen (openspec `admin-agent-type-page`,
 * "The screen has a judge tab"): the message judge of this agent type. A second
 * model reads every message the planner writes before it is scheduled, and
 * answers a fixed list of questions. The tab shows the mode (off, record only,
 * blocking) with a picker that saves at once, the model of the judge, and one
 * card per judgment with the exact question. Served from the list the judge
 * call is built from, so it cannot drift from the request.
 */
export function AgentTypeJudge({ agentType, judgmentKey }: Props) {
  const { t } = useT();
  const canChange = useViewer().can('agent_types.judge_mode');
  const [data, setData] = useState<AgentTypeJudgeData | null>(null);
  const [notice, setNotice] = useState<'saved' | 'load_failed' | 'save_failed' | null>(null);
  const [saving, setSaving] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setNotice(null);
    api
      .adminGetAgentTypeJudge(agentType)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setNotice('load_failed');
      });
    return () => {
      cancelled = true;
      clearTimeout(noticeTimer.current);
    };
  }, [agentType]);

  const known = judgmentKey ? data?.judgments.some((j) => j.key === judgmentKey) : false;
  const target = known ? judgmentKey : undefined;
  // Scroll to the judgment of the address after its card has opened.
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-section-id="${CSS.escape(target)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [target, data]);

  const changeMode = async (mode: JudgeMode) => {
    if (!data || mode === data.mode) return;
    setSaving(true);
    setNotice(null);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    try {
      setData(await api.adminSetAgentTypeJudgeMode(agentType, mode));
      setNotice('saved');
      noticeTimer.current = setTimeout(() => setNotice(null), 4000);
    } catch {
      // The picker stays on the saved mode: the state changes only on a successful answer.
      setNotice('save_failed');
    } finally {
      setSaving(false);
    }
  };

  if (!data) {
    return (
      <>
        <p className="muted agent-type-intro">{t.agentTypeJudgeIntro}</p>
        {notice === 'load_failed' ? <div className="error-banner">{t.agentTypeJudgeLoadFailed}</div> : <p className="muted">{t.loading}</p>}
      </>
    );
  }

  return (
    <>
      <p className="muted agent-type-intro">{t.agentTypeJudgeIntro}</p>

      <section className="card agent-type-judge-mode" data-judge-mode={data.mode}>
        <h3>{t.agentTypeJudgeModeTitle}</h3>
        <Gate permission="agent_types.judge_mode" shownAlways>
        <div className="agent-type-judge-modes" role="radiogroup" aria-label={t.agentTypeJudgeModeTitle} title={canChange ? undefined : t.limitedAccessMarkTitle}>
          {data.modes.map((mode) => (
            <label key={mode} className={`agent-type-judge-option ${mode === data.mode ? 'active' : ''}`} data-judge-option={mode}>
              <input type="radio" name={`judge-mode-${agentType}`} value={mode} checked={mode === data.mode} disabled={saving || !canChange} onChange={() => void changeMode(mode)} />
              <span className="agent-type-judge-option-text">
                <strong>{t.agentTypeJudgeModes[mode] ?? mode}</strong>
                <span className="muted">{t.agentTypeJudgeModeNotes[mode] ?? ''}</span>
              </span>
            </label>
          ))}
        </div>
        </Gate>
        {saving && <span className="muted">{t.saving}</span>}
        {notice === 'saved' && (
          <div className="ok-banner" data-judge-saved>
            {t.agentTypeJudgeModeSaved}
          </div>
        )}
        {notice === 'save_failed' && <div className="error-banner">{t.agentTypeJudgeModeSaveFailed}</div>}
        <p className="muted agent-type-note">{t.agentTypeJudgeLimit(data.maxRefusalsPerRun)}</p>
        <p className="muted agent-type-note">{t.agentTypeJudgeFailOpen}</p>
      </section>

      <section className="card" data-judge-model>
        <h3>{t.agentTypeJudgeModel}</h3>
        <dl className="agent-type-facts">
          <dt>{t.agentTypeModelLabel}</dt>
          <dd>
            <a className="agent-type-gate-link" href={routeHash({ screen: 'agentType', agentType, tab: 'models' })} title={t.agentTypeJudgeModelLink} data-judge-model-link>
              <Code value={MODEL_LABELS[data.model] ?? data.model} />
            </a>
          </dd>
          {data.backupModel && (
            <>
              <dt>{t.llmBackupLabel}</dt>
              <dd>
                <Code value={MODEL_LABELS[data.backupModel] ?? data.backupModel} />
              </dd>
            </>
          )}
        </dl>
        <p className="agent-type-note agent-type-judge-links">
          <a href={routeHash({ screen: 'agentType', agentType, tab: 'models' })}>{t.agentTypeJudgeModelLink}</a>
          {' · '}
          <a href={stageHash(agentType, STAGE)} data-judge-stage-link>
            {t.agentTypeJudgeStageLink}
          </a>
          {' · '}
          <a href={checkHash(agentType, STAGE)} data-judge-checks-link>
            {t.agentTypeJudgeChecksLink}
          </a>
        </p>
      </section>

      {judgmentKey && !target && (
        <div className="error-banner" data-judgment-not-found>
          {t.agentTypeJudgmentNotFound}{' '}
          <span className="mono" dir="ltr">
            {judgmentKey}
          </span>
        </div>
      )}

      {data.judgments.map((judgment) => (
        <div key={judgment.key} data-judgment={judgment.key}>
          <FoldCard
            head={
              <>
                <h4>{judgment.name}</h4>
                <Code value={judgment.key} />
                <CopyLink hash={judgmentHash(agentType, judgment.key)} id={judgment.key} />
              </>
            }
            note={judgment.checks}
            sectionId={judgment.key}
            linked={judgment.key === target}
            openNow={judgment.key === target}
          >
            <div className="agent-type-block-list" data-judgment-question>
              <div className="agent-type-stage-label">{t.agentTypeJudgmentQuestion}</div>
              {/* The question as the judge receives it: English, left to right. A sentence, so its lines wrap. */}
              <div className="llm-pane-wrap llm-pane-copy-right">
                <CopyButton text={judgment.question} title={t.agentTypeJudgmentCopy} />
                <Pane tone="prompt" ltr>
                  {judgment.question}
                </Pane>
              </div>
            </div>
          </FoldCard>
        </div>
      ))}
    </>
  );
}
