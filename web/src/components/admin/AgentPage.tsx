import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  api,
  ApiError,
  type AdminWaSenderStatus,
  type AgentInstance,
  type AgentTypeEmailInfo,
  type OrphanedWaNumber,
} from '../../api';
import { getAgentUI, getAgentUIIfKnown } from '../../agents/registry';
import { adminAgentName, flavourName, flavourThatBlocks, groupName } from '../../agents/groups';
import { FlavourClientsNote, flavourOnMessage } from './FlavourNotes';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { useT } from '../../i18n';
import { AgentConversationsCard } from './AgentConversationsCard';
import { ConfirmModal } from '../ConfirmModal';
import { BuyWaNumberModal } from './BuyWaNumberModal';
import { Dropdown } from '../Dropdown';
import { PictureCard } from './PictureCard';
import { Spinner } from '../Spinner';
import { WaPoolModal } from '../WaPoolModal';
import { taxYearOptions, type AccountantRow } from './shared';

/**
 * Activation is deliberate: an agent that emails clients cannot be turned on
 * without an address the admin agreed on with the accountant, so the modal
 * explains the implications and (on first activation) demands the address.
 * A re-enable keeps the instance's existing address and just explains that.
 */
function ActivateAgentModal({
  agentName,
  existingEmail,
  suggestedLocalPart,
  emailDomain,
  collectsTaxYear,
  initialTaxYear,
  onConfirm,
  onClose,
}: {
  agentName: string;
  /** Non-null on re-enable: the instance already has an address that will keep working. */
  existingEmail: string | null;
  suggestedLocalPart: string | null;
  emailDomain: string;
  /** The type's work is scoped to one tax year — the modal collects it alongside the address. */
  collectsTaxYear: boolean;
  /** Prefill: the instance's configured year on re-enable, else the derived default. */
  initialTaxYear: number;
  onConfirm: (emailLocalPart: string | null, taxYear: number | null) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [localPart, setLocalPart] = useState(suggestedLocalPart ?? '');
  const [taxYear, setTaxYear] = useState(initialTaxYear);
  const needsEmail = !existingEmail;

  // Portaled to <body>: ancestor cards have backdrop-filter/animated transforms,
  // which re-anchor position:fixed to the card instead of the viewport.
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal modal-confirm" onClick={(e) => e.stopPropagation()}>
        <h2>{`${t.adminAgentActivateTitle} — ${agentName}`}</h2>
        <p className="muted">
          {existingEmail ? t.adminAgentActivateResumeExplain(existingEmail) : t.adminAgentActivateEmailExplain}
        </p>
        {needsEmail && (
          <span className="wa-manual-entry" dir="ltr">
            <input
              dir="ltr"
              autoFocus
              aria-label={t.adminAgentActivateEmailLabel}
              placeholder={suggestedLocalPart ?? ''}
              value={localPart}
              onChange={(e) => setLocalPart(e.target.value)}
            />
            <span className="muted">@{emailDomain}</span>
          </span>
        )}
        {collectsTaxYear && (
          <>
            <p className="muted">{t.adminAgentActivateTaxYearExplain}</p>
            <span className="wa-manual-entry" dir="ltr">
              <span className="tax-year-dropdown">
                <Dropdown
                  value={String(taxYear)}
                  options={taxYearOptions(initialTaxYear)}
                  onChange={(v) => setTaxYear(Number(v))}
                />
              </span>
              <span className="muted">{t.adminAgentTaxYearLabel}</span>
            </span>
          </>
        )}
        <div className="btn-row modal-actions">
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            {t.cancel}
          </button>
          <button
            className="btn btn-primary"
            type="button"
            disabled={needsEmail && !localPart.trim()}
            onClick={() => {
              onClose();
              onConfirm(needsEmail ? localPart.trim() : null, collectsTaxYear ? taxYear : null);
            }}
          >
            {t.adminAgentActivateConfirm}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface Props {
  /** Null when the routed email matches no known accountant (stale link). */
  row: AccountantRow | null;
  agentType: string;
  onBackToList: () => void;
  onBackToAccountant: () => void;
}

/**
 * One agent of one accountant: the enable/disable toggle and the WhatsApp
 * number lifecycle. The number UI is state-driven — an assigned number offers
 * detach/release, an unassigned agent offers the three acquisition paths.
 */
export function AgentPage({ row, agentType, onBackToList, onBackToAccountant }: Props) {
  const { t } = useT();
  const { can, canAny } = useViewer();
  const ui = getAgentUI(agentType);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const userId = row?.user?.id ?? null;
  const [agentInfo, setAgentInfo] = useState<{
    agents: AgentInstance[];
    availableTypes: string[];
    emailInfoByType: Record<string, AgentTypeEmailInfo>;
    emailDomain: string;
    defaultTaxYear: number;
  } | null>(null);
  const loadAgents = useCallback(async () => {
    if (!userId) return;
    setAgentInfo(await api.adminListAccountantAgents(userId));
  }, [userId]);
  useEffect(() => {
    setAgentInfo(null);
    loadAgents().catch(() => {});
  }, [loadAgents]);

  const instance = useMemo(() => agentInfo?.agents.find((a) => a.agentType === agentType) ?? null, [agentInfo, agentType]);

  // Email facts must exist before the instance does — first activation is
  // where the mandatory address gets collected.
  const typeEmailInfo = agentInfo?.emailInfoByType?.[agentType] ?? null;
  const emailCapable = instance ? Boolean(instance.emailCapable) : Boolean(typeEmailInfo?.emailCapable);
  const suggestedLocalPart = instance?.suggestedEmailLocalPart ?? typeEmailInfo?.suggestedEmailLocalPart ?? null;
  const taxYearCapable = instance ? Boolean(instance.taxYearCapable) : Boolean(typeEmailInfo?.taxYearCapable);

  // The address input starts from the assigned local part, else the derived
  // suggestion, so "enable → confirm the default" is a single click.
  const [emailLocalPart, setEmailLocalPart] = useState('');
  const [confirmingEmailChange, setConfirmingEmailChange] = useState(false);
  const [confirmingEmailAssign, setConfirmingEmailAssign] = useState(false);
  const [activating, setActivating] = useState(false);
  useEffect(() => {
    setEmailLocalPart(instance?.emailAddress?.split('@')[0] ?? instance?.suggestedEmailLocalPart ?? '');
  }, [instance?.emailAddress, instance?.suggestedEmailLocalPart]);

  // The tax-year select tracks the configured year, falling back to the derived default.
  const [taxYearInput, setTaxYearInput] = useState<number | null>(null);
  useEffect(() => {
    setTaxYearInput(instance?.taxYear ?? agentInfo?.defaultTaxYear ?? null);
  }, [instance?.taxYear, agentInfo?.defaultTaxYear]);

  // The collection-window input tracks the stored days (default 14).
  const [windowInput, setWindowInput] = useState<string>('14');
  useEffect(() => {
    setWindowInput(String(instance?.collectionWindowDays ?? 14));
  }, [instance?.collectionWindowDays]);
  const windowDays = /^\d+$/.test(windowInput) ? Number(windowInput) : null;
  const windowValid = windowDays !== null && windowDays >= 1 && windowDays <= 365;

  // The unassigned-numbers pool: shown as a count on the pool option and
  // offered in the picker modal.
  const [orphans, setOrphans] = useState<OrphanedWaNumber[] | null>(null);
  const [orphansError, setOrphansError] = useState<string | null>(null);
  const loadOrphans = useCallback(async () => {
    setOrphansError(null);
    try {
      setOrphans((await api.adminListOrphanedWaNumbers()).numbers);
    } catch (err) {
      setOrphans([]);
      setOrphansError(err instanceof ApiError ? err.message : t.adminOrphanNumbersLoadFailed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void loadOrphans();
  }, [loadOrphans]);

  // Pilot supervision (the collector agent types): review mode + the hidden
  // admin pause. Both invisible to the accountant.
  const [confirmingReviewMode, setConfirmingReviewMode] = useState(false);
  const [confirmingAdminPause, setConfirmingAdminPause] = useState(false);
  // First-message approval (manual-kickoff types only): on = new clients enroll
  // paused with a held first message; off = they start right away.
  const [confirmingFirstMessageApproval, setConfirmingFirstMessageApproval] = useState(false);

  const [manualNumber, setManualNumber] = useState('');
  const [poolPicking, setPoolPicking] = useState(false);
  const [confirmingBuy, setConfirmingBuy] = useState(false);
  const [buying, setBuying] = useState(false);
  const [confirmingRelease, setConfirmingRelease] = useState(false);
  const [releasing, setReleasing] = useState(false);

  // An assignment alone doesn't mean the number can send: Meta registration can
  // fail after provisioning "succeeded", leaving the sender OFFLINE and every
  // send rejected. Show Twilio's live state next to the number, polling while
  // registration is still settling.
  const [waStatus, setWaStatus] = useState<AdminWaSenderStatus | null>(null);
  const [waStatusRecheck, setWaStatusRecheck] = useState(0);
  const instanceId = instance?.id ?? null;
  const waPhoneNumber = instance?.waPhoneNumber ?? null;
  useEffect(() => {
    setWaStatus(null);
    if (!instanceId || !waPhoneNumber) return;
    let cancelled = false;
    let timer: number | undefined;
    const check = async () => {
      try {
        const status = await api.adminGetWaSenderStatus(instanceId);
        if (cancelled) return;
        setWaStatus(status);
        if (status.senderStatus === 'CREATING') timer = window.setTimeout(() => void check(), 5000);
      } catch {
        if (!cancelled) setWaStatus({ phoneNumber: waPhoneNumber, senderStatus: 'UNKNOWN', offlineReasons: [] });
      }
    };
    void check();
    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [instanceId, waPhoneNumber, waStatusRecheck]);

  const run = async (op: () => Promise<unknown>, failMessage: string, conflictMessage?: string) => {
    setBusy(true);
    setError(null);
    try {
      await op();
      setManualNumber('');
      await loadAgents();
      void loadOrphans();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'group_flavour_on') setError(flavourOnMessage(err, t));
      else if (err instanceof ApiError && err.status === 409) setError(conflictMessage ?? t.adminWaNumberConflict);
      else setError(err instanceof ApiError ? err.message : failMessage);
    } finally {
      setBusy(false);
    }
  };

  // The agent's own icon. The server pushes the new effective picture to the
  // agent's sender in the same call; a Twilio failure keeps the picture saved.
  const [iconNotice, setIconNotice] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const changeIcon = async (op: () => Promise<{ waProfileUpdated: boolean | null }>) => {
    setIconNotice(null);
    await run(async () => {
      const result = await op();
      if (result.waProfileUpdated === true) setIconNotice({ kind: 'info', text: t.agentIconWaUpdated });
      if (result.waProfileUpdated === false) setIconNotice({ kind: 'error', text: t.agentIconWaFailed });
    }, t.agentIconSaveFailed);
  };
  const iconLevelLabel = (level: 'agent' | 'app' | 'default' | undefined) =>
    level === 'agent' ? t.agentIconLevelOwn : level === 'app' ? t.agentIconLevelApp : t.agentIconLevelDefault;

  const saveAgentEmail = () =>
    run(
      () => api.adminSetAgentEmail(instance!.id, emailLocalPart.trim()),
      t.adminAgentEmailSaveFailed,
      t.adminAgentEmailConflict,
    );

  // While another flavour of the group is on for the accountant, this one cannot be turned on: the server refuses it (openspec `agent-type-groups`).
  const blockingFlavour = instance?.enabled ? undefined : flavourThatBlocks(agentType, agentInfo?.agents ?? []);

  const toggleEnabled = async () => {
    if (!userId) return;
    const enable = !(instance?.enabled ?? false);
    // Email-capable / year-scoped agents activate through the modal: it explains
    // the implications and collects the mandatory address and/or tax year.
    if (enable && (emailCapable || taxYearCapable)) {
      setActivating(true);
      return;
    }
    await run(
      () => (enable ? api.adminEnableAgent(userId, agentType) : api.adminDisableAgent(userId, agentType)),
      t.adminAgentsUpdateFailed,
    );
  };

  const activate = (chosenLocalPart: string | null, chosenTaxYear: number | null) => {
    if (!userId) return;
    void run(
      () => api.adminEnableAgent(userId, agentType, chosenLocalPart ?? undefined, chosenTaxYear ?? undefined),
      t.adminAgentsUpdateFailed,
      t.adminAgentEmailConflict,
    );
  };

  const breadcrumbs = (
    <nav className="breadcrumbs" aria-label={t.accountantsLabel}>
      <button className="breadcrumb-link" onClick={onBackToList}>
        {t.accountantsLabel}
      </button>
      <span className="breadcrumb-sep">/</span>
      <button className="breadcrumb-link" onClick={onBackToAccountant}>
        {row ? (row.name ?? row.email) : '…'}
      </button>
      <span className="breadcrumb-sep">/</span>
      <span className="breadcrumb-current">{adminAgentName(instance?.name, ui, t)}</span>
    </nav>
  );

  if (!row || !row.user) {
    return (
      <>
        {breadcrumbs}
        <section className="card">
          <p className="muted">{t.adminAccountantNotFound}</p>
          <button className="btn btn-ghost" onClick={onBackToList}>
            {t.adminBackToList}
          </button>
        </section>
      </>
    );
  }

  return (
    <>
      {breadcrumbs}
      {error && <div className="error-banner">{error}</div>}

      <section className="card">
        <div className="card-header">
          <div className="card-title-row">
            <h2>{instance?.name ?? groupName(ui, t)}</h2>
            {/* Which flavour the accountant has: admin screens only (openspec `agent-type-groups`). */}
            {flavourName(agentType, t) && <span className="badge badge-neutral agent-flavour-badge">{t.adminFlavourLabel(flavourName(agentType, t)!)}</span>}
            {instance?.enabled && <span className="badge badge-success">{t.activeBadge}</span>}
          </div>
          {agentInfo && (<Gate permission={instance?.enabled ? 'agents.disable' : 'agents.enable'}>
            <button className="btn btn-ghost btn-small" disabled={busy || Boolean(blockingFlavour)} onClick={toggleEnabled}>
              {instance?.enabled ? t.adminAgentDisable : t.adminAgentEnable}
            </button>
          </Gate>)}
        </div>
        <p className="muted">{t[ui.descriptionKey]}</p>
        {blockingFlavour && <p className="muted">{t.adminFlavourOn(adminAgentName(blockingFlavour.name, getAgentUI(blockingFlavour.agentType), t))}</p>}
        {!instance?.enabled && !blockingFlavour && <FlavourClientsNote agentType={agentType} agents={agentInfo?.agents ?? []} />}
        {agentInfo && !instance && (
          <p className="muted">
            {t.adminAgentNotInstantiated}
            {emailCapable ? ` ${t.adminAgentNotInstantiatedEmail}` : ''}
          </p>
        )}
        {!agentInfo && <p className="muted">{t.loading}</p>}
      </section>

      {instance && instance.emailCapable && (
        <section className="card">
          <div className="settings-section">
            <h3>{t.adminAgentEmailTitle}</h3>
            <p className="muted">{t.adminAgentEmailDesc}</p>

            {instance.emailAddress && (
              <div className="wa-number-display" dir="ltr">
                {instance.emailAddress}
              </div>
            )}

            <Gate permission="agents.email">
              <div className="wa-action-row">
                <span className="doc-text">
                  <span className="doc-name">
                    {instance.emailAddress ? t.adminAgentEmailChange : t.adminAgentEmailAssign}
                  </span>
                  <span className="doc-desc muted">
                    {instance.emailAddress ? t.adminAgentEmailChangeDesc : t.adminAgentEmailAssignDesc}
                  </span>
                </span>
                <span className="wa-manual-entry" dir="ltr">
                  <input
                    dir="ltr"
                    aria-label={t.adminAgentEmailTitle}
                    placeholder={instance.suggestedEmailLocalPart ?? ''}
                    value={emailLocalPart}
                    disabled={busy}
                    onChange={(e) => setEmailLocalPart(e.target.value)}
                  />
                  <span className="muted">@{agentInfo?.emailDomain}</span>
                  <button
                    className="btn btn-ghost btn-small"
                    disabled={
                      busy ||
                      !emailLocalPart.trim() ||
                      `${emailLocalPart.trim().toLowerCase()}@${agentInfo?.emailDomain}` === instance.emailAddress
                    }
                    onClick={() => (instance.emailAddress ? setConfirmingEmailChange(true) : setConfirmingEmailAssign(true))}
                  >
                    {t.adminAgentEmailSave}
                  </button>
                </span>
              </div>
            </Gate>
          </div>
        </section>
      )}

      {instance && instance.taxYearCapable && (
        <section className="card">
          <div className="settings-section">
            <h3>{t.adminAgentTaxYearTitle}</h3>
            <p className="muted">{t.adminAgentTaxYearDesc}</p>

            <div className="wa-number-display" dir="ltr">
              {instance.taxYear ?? agentInfo?.defaultTaxYear}
            </div>

            <Gate permission="agents.tax_year">
              <div className="wa-action-row">
                <span className="doc-text">
                  <span className="doc-name">{t.adminAgentTaxYearChange}</span>
                  <span className="doc-desc muted">{t.adminAgentTaxYearChangeDesc}</span>
                </span>
                <span className="wa-manual-entry" dir="ltr">
                  <span className="tax-year-dropdown">
                    <Dropdown
                      value={taxYearInput !== null ? String(taxYearInput) : ''}
                      options={taxYearOptions(instance.taxYear ?? agentInfo?.defaultTaxYear ?? null)}
                      onChange={(v) => setTaxYearInput(Number(v))}
                    />
                  </span>
                  <button
                    className="btn btn-ghost btn-small"
                    disabled={
                      busy ||
                      taxYearInput === null ||
                      taxYearInput === (instance.taxYear ?? agentInfo?.defaultTaxYear)
                    }
                    onClick={() =>
                      run(() => api.adminSetAgentTaxYear(instance.id, taxYearInput!), t.adminAgentTaxYearSaveFailed)
                    }
                  >
                    {t.adminAgentEmailSave}
                  </button>
                </span>
              </div>
            </Gate>
          </div>
        </section>
      )}

      {instance && instance.collectionWindowCapable && (
        <section className="card">
          <div className="settings-section">
            <h3>{t.adminAgentWindowTitle}</h3>
            <p className="muted">{t.adminAgentWindowDesc}</p>

            <div className="wa-number-display" dir="ltr">
              {t.adminAgentWindowDays(instance.collectionWindowDays ?? 14)}
            </div>

            <Gate permission="agents.collection_window">
              <div className="wa-action-row">
                <span className="doc-text">
                  <span className="doc-name">{t.adminAgentWindowChange}</span>
                  <span className="doc-desc muted">{t.adminAgentWindowChangeDesc}</span>
                </span>
                <span className="wa-manual-entry" dir="ltr">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={windowInput}
                    onChange={(e) => setWindowInput(e.target.value)}
                    aria-label={t.adminAgentWindowTitle}
                  />
                  <button
                    className="btn btn-ghost btn-small"
                    disabled={busy || !windowValid || windowDays === (instance.collectionWindowDays ?? 14)}
                    onClick={() =>
                      run(() => api.adminSetAgentCollectionWindow(instance.id, windowDays!), t.adminAgentWindowSaveFailed)
                    }
                  >
                    {t.adminAgentEmailSave}
                  </button>
                </span>
              </div>
            </Gate>
          </div>
        </section>
      )}

      {instance && instance.effectivePicture && (
        <section className="card">
          <PictureCard
            title={t.agentIconTitle}
            description={t.agentIconDesc}
            pictureUrl={instance.effectivePicture.url}
            levelLabel={iconLevelLabel(instance.effectivePicture.level)}
            hasOwn={Boolean(instance.logoUrl)}
            busy={busy}
            onUpload={(file) => void changeIcon(() => api.adminUploadAgentLogo(instance.id, file))}
            onRemove={() => void changeIcon(() => api.adminDeleteAgentLogo(instance.id))}
            notice={iconNotice}
            canEdit={can('agents.logo')}
            permission="agents.logo"
          />
        </section>
      )}

      {instance && getAgentUIIfKnown(agentType) !== undefined && (
        <section className="card">
          <div className="settings-section">
            <h3>{t.adminSupervisionTitle}</h3>
            <p className="muted">{t.adminSupervisionDesc}</p>

            {instance.firstMessageApprovalCapable && (
              <div className="wa-action-row">
                <span className="doc-text">
                  <span className="doc-name">
                    {t.adminFirstMessageApprovalLabel}
                    {instance.firstMessageApproval === false && (
                      <span className="badge badge-pending">{t.adminFirstMessageApprovalOffBadge}</span>
                    )}
                  </span>
                  <span className="doc-desc muted">{t.adminFirstMessageApprovalDesc}</span>
                </span>
                <Gate permission="agents.first_message_approval">
                  <button
                    className="btn btn-ghost btn-small"
                    disabled={busy}
                    onClick={() => setConfirmingFirstMessageApproval(true)}
                  >
                    {instance.firstMessageApproval === false ? t.adminFirstMessageApprovalEnable : t.adminFirstMessageApprovalDisable}
                  </button>
                </Gate>
              </div>
            )}

            <div className="wa-action-row">
              <span className="doc-text">
                <span className="doc-name">
                  {t.adminReviewModeLabel}
                  {instance.reviewMode && <span className="badge badge-pending">{t.adminReviewModeOnBadge}</span>}
                </span>
                <span className="doc-desc muted">{t.adminReviewModeDesc}</span>
              </span>
              <Gate permission="agents.review_mode">
                <button
                  className="btn btn-ghost btn-small"
                  disabled={busy}
                  onClick={() => setConfirmingReviewMode(true)}
                >
                  {instance.reviewMode ? t.adminReviewModeDisable : t.adminReviewModeEnable}
                </button>
              </Gate>
            </div>

            <div className="wa-action-row danger">
              <span className="doc-text">
                <span className="doc-name">
                  {t.adminAgentPauseLabel}
                  {instance.adminPaused && <span className="badge badge-danger">{t.adminAgentPausedBadge}</span>}
                </span>
                <span className="doc-desc muted">{t.adminAgentPauseDesc}</span>
              </span>
              <Gate permission="agents.pause">
                <button
                  className={`btn btn-ghost btn-small ${instance.adminPaused ? '' : 'danger-action'}`}
                  disabled={busy}
                  onClick={() => setConfirmingAdminPause(true)}
                >
                  {instance.adminPaused ? t.adminAgentResume : t.adminAgentPause}
                </button>
              </Gate>
            </div>
          </div>
        </section>
      )}

      {instance && <AgentConversationsCard instanceId={instance.id} />}

      {instance && (
        <section className="card">
          <div className="settings-section">
            <h3>{t.agentWhatsApp}</h3>
            <p className="muted">{t.agentWhatsAppDesc}</p>

            {instance.waPhoneNumber ? (
              <>
                <div className="wa-number-line">
                  <div className="wa-number-display" dir="ltr">
                    {instance.waPhoneNumber}
                  </div>
                  {waStatus === null ? (
                    <span className="badge badge-neutral">
                      <Spinner /> {t.adminWaStatusChecking}
                    </span>
                  ) : waStatus.senderStatus === 'ONLINE' ? (
                    <span className="badge badge-success">{t.adminWaStatusOnline}</span>
                  ) : waStatus.senderStatus === 'CREATING' ? (
                    <span className="badge badge-pending">
                      <Spinner /> {t.adminWaStatusCreating}
                    </span>
                  ) : waStatus.senderStatus === 'UNREGISTERED' ? (
                    <span className="badge badge-danger">{t.adminWaStatusUnregistered}</span>
                  ) : waStatus.senderStatus === 'UNKNOWN' ? (
                    <span className="badge badge-neutral">{t.adminWaStatusUnknown}</span>
                  ) : (
                    <span className="badge badge-danger">{t.adminWaStatusOffline}</span>
                  )}
                  {waStatus !== null && waStatus.senderStatus !== 'CREATING' && waStatus.senderStatus !== 'ONLINE' && (
                    <button
                      className="btn btn-ghost btn-small"
                      disabled={busy}
                      onClick={() => setWaStatusRecheck((n) => n + 1)}
                    >
                      {t.adminWaStatusRecheck}
                    </button>
                  )}
                </div>
                {instance.waDisplayName && (
                  <p className="muted wa-display-name-line">
                    {t.adminWaDisplayNameShown} <span dir="auto">{instance.waDisplayName}</span>
                  </p>
                )}
                {waStatus !== null && (waStatus.senderStatus === 'OFFLINE' || waStatus.senderStatus === 'UNREGISTERED') && (
                  <div className="error-banner">
                    {waStatus.senderStatus === 'UNREGISTERED' ? (
                      t.adminWaStatusUnregisteredExplain
                    ) : (
                      <>
                        {t.adminWaStatusOfflineExplain}
                        {waStatus.offlineReasons.map((r) => (
                          <div key={r.code} dir="ltr" className="wa-offline-reason">
                            {r.code}: {r.message}
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                )}
                <Gate permission="wa.detach">
                  <div className="wa-action-row">
                    <span className="doc-text">
                      <span className="doc-name">{t.adminWaDetachAction}</span>
                      <span className="doc-desc muted">{t.adminWaDetachDesc}</span>
                    </span>
                    <button
                      className="btn btn-ghost btn-small"
                      disabled={busy}
                      onClick={() => run(() => api.adminDeleteWaSender(instance.id), t.adminWaNumberSaveFailed)}
                    >
                      {t.adminWaDetachAction}
                    </button>
                  </div>
                </Gate>
                <Gate permission="wa.release">
                  <div className="wa-action-row danger">
                    <span className="doc-text">
                      <span className="doc-name">{t.adminWaNumberRelease}</span>
                      <span className="doc-desc muted">{t.adminWaNumberReleaseTitle}</span>
                    </span>
                    <button
                      className="btn btn-ghost btn-small danger-action"
                      disabled={busy}
                      onClick={() => setConfirmingRelease(true)}
                    >
                      {releasing ? (
                        <>
                          <Spinner />
                          {t.adminWaNumberReleasing}
                        </>
                      ) : (
                        t.adminWaNumberRelease
                      )}
                    </button>
                  </div>
                </Gate>
              </>
            ) : (
              <>
                <p className="muted">{canAny('wa.assign', 'wa.buy') ? t.adminWaAssignLead : t.adminWaNumberNone}</p>
                {orphansError && <div className="error-banner">{orphansError}</div>}

                <Gate permission="wa.assign">
                  <div className="wa-action-row">
                    <span className="doc-text">
                      <span className="doc-name">{t.adminWaPoolButton}</span>
                      <span className="doc-desc muted">
                        {orphans === null
                          ? t.loading
                          : orphans.length === 0
                            ? t.adminWaOptionPoolEmpty
                            : t.adminWaOptionPoolDesc(orphans.length)}
                      </span>
                    </span>
                    <button
                      className="btn btn-ghost btn-small"
                      disabled={busy || orphans?.length === 0}
                      onClick={() => setPoolPicking(true)}
                    >
                      {t.adminWaPoolSelect}
                    </button>
                  </div>
                </Gate>

                <Gate permission="wa.buy">
                  <div className="wa-action-row">
                    <span className="doc-text">
                      <span className="doc-name">{t.adminWaNumberBuy}</span>
                      <span className="doc-desc muted">{t.adminWaOptionBuyDesc}</span>
                    </span>
                    <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => setConfirmingBuy(true)}>
                      {buying ? (
                        <>
                          <Spinner />
                          {t.adminWaNumberBuying}
                        </>
                      ) : (
                        t.adminWaNumberBuy
                      )}
                    </button>
                  </div>
                </Gate>

                <Gate permission="wa.assign">
                  <div className="wa-action-row">
                    <span className="doc-text">
                      <span className="doc-name">{t.adminWaOptionManualTitle}</span>
                      <span className="doc-desc muted">{t.adminWaOptionManualDesc}</span>
                    </span>
                    <span className="wa-manual-entry">
                      <input
                        dir="ltr"
                        aria-label={t.adminWaNumberLabel}
                        placeholder="+15551234567"
                        value={manualNumber}
                        disabled={busy}
                        onChange={(e) => setManualNumber(e.target.value)}
                      />
                      <button
                        className="btn btn-ghost btn-small"
                        disabled={busy || !manualNumber.trim()}
                        onClick={() =>
                          run(() => api.adminSetWaSender(instance.id, manualNumber.trim()), t.adminWaNumberSaveFailed)
                        }
                      >
                        {t.adminWaNumberSave}
                      </button>
                    </span>
                  </div>
                </Gate>
              </>
            )}
          </div>
        </section>
      )}

      {poolPicking && instance && (
        <WaPoolModal
          numbers={orphans}
          error={orphansError}
          onSelect={(phoneNumber) => {
            setPoolPicking(false);
            void run(() => api.adminSetWaSender(instance.id, phoneNumber), t.adminWaNumberSaveFailed);
          }}
          onClose={() => setPoolPicking(false)}
        />
      )}

      {activating && userId && (
        <ActivateAgentModal
          agentName={adminAgentName(instance?.name, ui, t)}
          existingEmail={instance?.emailAddress ?? null}
          suggestedLocalPart={suggestedLocalPart}
          emailDomain={agentInfo?.emailDomain ?? ''}
          collectsTaxYear={taxYearCapable}
          initialTaxYear={instance?.taxYear ?? agentInfo?.defaultTaxYear ?? new Date().getFullYear() - 1}
          onConfirm={activate}
          onClose={() => setActivating(false)}
        />
      )}

      {confirmingEmailAssign && instance && (
        <ConfirmModal
          title={t.adminAgentEmailAssign}
          note={t.adminAgentEmailAssignConfirm(`${emailLocalPart.trim().toLowerCase()}@${agentInfo?.emailDomain}`)}
          confirmLabel={t.adminAgentEmailSave}
          onConfirm={() => {
            setConfirmingEmailAssign(false);
            void saveAgentEmail();
          }}
          onClose={() => setConfirmingEmailAssign(false)}
        />
      )}

      {confirmingEmailChange && instance?.emailAddress && (
        <ConfirmModal
          title={t.adminAgentEmailChange}
          note={t.adminAgentEmailChangeConfirm(instance.emailAddress)}
          confirmLabel={t.adminAgentEmailChange}
          danger
          onConfirm={() => {
            setConfirmingEmailChange(false);
            void saveAgentEmail();
          }}
          onClose={() => setConfirmingEmailChange(false)}
        />
      )}

      {confirmingFirstMessageApproval && instance && (
        <ConfirmModal
          title={t.adminFirstMessageApprovalLabel}
          note={
            instance.firstMessageApproval === false
              ? t.adminFirstMessageApprovalEnableConfirm
              : t.adminFirstMessageApprovalDisableConfirm
          }
          confirmLabel={
            instance.firstMessageApproval === false ? t.adminFirstMessageApprovalEnable : t.adminFirstMessageApprovalDisable
          }
          danger={instance.firstMessageApproval !== false}
          onConfirm={() => {
            setConfirmingFirstMessageApproval(false);
            void run(
              () => api.adminSetAgentFirstMessageApproval(instance.id, instance.firstMessageApproval === false),
              t.adminFirstMessageApprovalSaveFailed,
            );
          }}
          onClose={() => setConfirmingFirstMessageApproval(false)}
        />
      )}

      {confirmingReviewMode && instance && (
        <ConfirmModal
          title={t.adminReviewModeLabel}
          note={instance.reviewMode ? t.adminReviewModeDisableConfirm : t.adminReviewModeEnableConfirm}
          confirmLabel={instance.reviewMode ? t.adminReviewModeDisable : t.adminReviewModeEnable}
          danger={instance.reviewMode}
          onConfirm={() => {
            setConfirmingReviewMode(false);
            void run(
              () => api.adminSetAgentReviewMode(instance.id, !instance.reviewMode),
              t.adminSupervisionSaveFailed,
            );
          }}
          onClose={() => setConfirmingReviewMode(false)}
        />
      )}

      {confirmingAdminPause && instance && (
        <ConfirmModal
          title={t.adminAgentPauseLabel}
          note={instance.adminPaused ? t.adminAgentResumeConfirm : t.adminAgentPauseConfirm}
          confirmLabel={instance.adminPaused ? t.adminAgentResume : t.adminAgentPause}
          danger={!instance.adminPaused}
          onConfirm={() => {
            setConfirmingAdminPause(false);
            void run(
              () => api.adminSetAgentAdminPause(instance.id, !instance.adminPaused),
              t.adminSupervisionSaveFailed,
            );
          }}
          onClose={() => setConfirmingAdminPause(false)}
        />
      )}

      {confirmingBuy && instance && (
        <BuyWaNumberModal
          agentInstanceId={instance.id}
          onConfirm={(displayName) => {
            setBuying(true);
            void run(() => api.adminProvisionWaSender(instance.id, displayName), t.adminWaNumberBuyFailed).finally(() =>
              setBuying(false),
            );
          }}
          onClose={() => setConfirmingBuy(false)}
        />
      )}

      {confirmingRelease && instance?.waPhoneNumber && (
        <ConfirmModal
          title={t.adminWaNumberRelease}
          note={t.adminWaNumberReleaseConfirm(instance.waPhoneNumber)}
          confirmLabel={t.adminWaNumberRelease}
          danger
          onConfirm={() => {
            setReleasing(true);
            void run(() => api.adminReleaseWaSender(instance.id), t.adminWaNumberReleaseFailed).finally(() =>
              setReleasing(false),
            );
          }}
          onClose={() => setConfirmingRelease(false)}
        />
      )}
    </>
  );
}
