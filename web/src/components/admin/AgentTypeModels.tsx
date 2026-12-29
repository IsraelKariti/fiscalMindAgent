import { useEffect, useRef, useState } from 'react';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { api, ApiError, type AgentTypeModelsState, type CacheTtl, type LlmCallPurpose, type LlmOutageState } from '../../api';
import { humanizePurpose } from '../../format';
import { useT } from '../../i18n';
import { HeldProviderChip } from './OutageBar';
import { MODEL_LABELS, providerOfModel } from './shared';

interface Props {
  agentType: string;
}

/**
 * The models tab of the agent type screen (openspec `agent-type-model-settings`):
 * for each stage this agent type runs, its model and its backup model, and the
 * Anthropic cache lifetime of this agent type. A change is saved at once and
 * applies from the next call of this agent type only.
 */
export function AgentTypeModels({ agentType }: Props) {
  const { t } = useT();
  const canChange = useViewer().can('agent_types.models');
  const [models, setModels] = useState<AgentTypeModelsState | null>(null);
  // The open provider outage holds (openspec `llm-provider-outage`): a chip next to a held provider's models.
  const [outage, setOutage] = useState<LlmOutageState | null>(null);
  // A refused save keeps the server's message (e.g. "backup must be from a
  // different provider"), so the admin reads why; the pickers stay on the
  // saved state because the state is only replaced by a successful answer.
  const [notice, setNotice] = useState<'saved' | 'load_failed' | { error: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    let cancelled = false;
    setModels(null);
    setNotice(null);
    api
      .adminGetAgentTypeModels(agentType)
      .then((m) => {
        if (!cancelled) setModels(m);
      })
      .catch(() => {
        if (!cancelled) setNotice('load_failed');
      });
    api
      .adminGetLlmOutage()
      .then((o) => {
        if (!cancelled) setOutage(o);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      clearTimeout(noticeTimer.current);
    };
  }, [agentType]);

  const save = async (run: () => Promise<AgentTypeModelsState>) => {
    setSaving(true);
    setNotice(null);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    try {
      setModels(await run());
      setNotice('saved');
      noticeTimer.current = setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      const message = err instanceof ApiError && err.status === 400 ? err.message : t.llmModelSaveFailed;
      setNotice({ error: message.includes('different provider') ? t.llmBackupSameProvider : message });
    } finally {
      setSaving(false);
    }
  };

  const changeModel = (purpose: LlmCallPurpose, model: string) => save(() => api.adminSetAgentTypePurposeModel(agentType, purpose, model));
  /** The backup model of one stage (openspec `llm-model-settings`); '' clears it. */
  const changeBackup = (purpose: LlmCallPurpose, model: string) =>
    save(() => api.adminSetAgentTypePurposeBackupModel(agentType, purpose, model === '' ? null : model));
  const changeCacheTtl = (cacheTtl: CacheTtl) => save(() => api.adminSetAgentTypeCacheTtl(agentType, cacheTtl));

  if (!models) {
    return <section className="card">{notice === 'load_failed' ? <div className="error-banner">{t.llmModelLoadFailed}</div> : <p className="muted">{t.loading}</p>}</section>;
  }

  return (
    <>
      <section className="card">
        <h3>{t.agentTypeModelsTitle}</h3>
        <p className="muted">{t.agentTypeModelsDesc}</p>
        {saving && <span className="muted">{t.saving}</span>}
        {notice === 'saved' && <div className="ok-banner">{t.agentTypeModelsSaved}</div>}
        {notice !== null && typeof notice === 'object' && <div className="error-banner">{notice.error}</div>}
      </section>

      {models.stages.map((stage) => {
        // The model a stage actually runs on: its own pick, else the platform-wide model.
        const primary = stage.model ?? models.defaultModel;
        const primaryProvider = providerOfModel(primary);
        const stageLabel = t.llmPurposeLabels[stage.purpose] ?? humanizePurpose(stage.purpose);
        return (
          <section className="card" key={stage.purpose} data-stage={stage.purpose}>
            <h3>
              {stageLabel} <HeldProviderChip provider={primaryProvider} holds={outage?.holds ?? null} />
            </h3>
            <Gate permission="agent_types.models" shownAlways>
            <div className="agent-type-model-pickers" title={canChange ? undefined : t.limitedAccessMarkTitle}>
              <label>
                <span>{t.agentTypeModelLabel}</span>
                <div className="model-picker model-picker--fill" dir="ltr">
                  <select value={primary} disabled={saving || !canChange} aria-label={stageLabel} onChange={(e) => changeModel(stage.purpose, e.target.value)}>
                    {/* The default model may predate the options list; keep it selectable. */}
                    {!models.options.includes(primary) && <option value={primary}>{primary}</option>}
                    {models.options.map((m) => (
                      <option key={m} value={m}>
                        {MODEL_LABELS[m] ?? m}
                      </option>
                    ))}
                  </select>
                </div>
                {stage.model === null && <span className="muted agent-type-model-note">{t.agentTypeModelDefault}</span>}
              </label>
              {/* The backup takes the call when the primary does not answer; only other providers are offered (openspec `llm-model-settings`). */}
              <label>
                <span>{t.llmBackupLabel}</span>
                <div className="model-picker model-picker--fill" dir="ltr">
                  <select
                    value={stage.backup ?? ''}
                    disabled={saving || !canChange}
                    aria-label={`${stageLabel} — ${t.llmBackupLabel}`}
                    onChange={(e) => changeBackup(stage.purpose, e.target.value)}
                  >
                    <option value="">{t.llmBackupNone}</option>
                    {models.options
                      .filter((m) => providerOfModel(m) !== primaryProvider)
                      .map((m) => (
                        <option key={m} value={m}>
                          {MODEL_LABELS[m] ?? m}
                        </option>
                      ))}
                  </select>
                </div>
              </label>
            </div>
            </Gate>
          </section>
        );
      })}

      {/* How long Anthropic keeps the cached start of a prompt; shown only when Anthropic can be called. */}
      {models.anthropicAvailable && (
        <section className="card" data-stage="cache-ttl">
          <h3>{t.llmCacheTtlLabel}</h3>
          <Gate permission="agent_types.models" shownAlways>
          <div className="agent-type-model-pickers" title={canChange ? undefined : t.limitedAccessMarkTitle}>
            <label>
              <div className="model-picker model-picker--fill">
                <select value={models.cacheTtl} disabled={saving || !canChange} aria-label={t.llmCacheTtlLabel} onChange={(e) => changeCacheTtl(e.target.value as CacheTtl)}>
                  <option value="5m">{t.cacheTtl5m}</option>
                  <option value="1h">{t.cacheTtl1h}</option>
                </select>
              </div>
            </label>
          </div>
          </Gate>
          <p className="muted">{t.llmCacheTtlDesc}</p>
        </section>
      )}
    </>
  );
}
