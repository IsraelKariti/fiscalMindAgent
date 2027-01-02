import { useEffect, useState } from 'react';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { api, ApiError, type TwilioNumber } from '../../api';
import { getAgentUIIfKnown } from '../../agents/registry';
import { adminAgentTypeName } from '../../agents/groups';
import { formatTimestamp } from '../../format';
import { useT } from '../../i18n';
import { ConfirmModal } from '../ConfirmModal';
import { Spinner } from '../Spinner';

interface Props {
  /** Opens the admin page of the agent that uses a number. */
  onOpenAgent: (accountantEmail: string, agentType: string) => void;
}

const STATUS_BADGE: Record<TwilioNumber['status'], string> = {
  in_use_here: 'badge badge-success',
  available: 'badge badge-pending',
  other_environment: 'badge badge-neutral',
};

/**
 * Twilio numbers (openspec `admin-twilio-numbers`): one card per phone number,
 * stacked in one column. Each card states who uses the number — an agent of
 * this environment (with its accountant), another environment, or nobody.
 * Only a number nobody uses can be released from here.
 */
export function AdminTwilio({ onOpenAgent }: Props) {
  const { t } = useT();
  const { can } = useViewer();
  // The owner line opens the agent's page, which belongs to the accountants screen.
  const canOpenAgent = can('screen.accountants');
  const [numbers, setNumbers] = useState<TwilioNumber[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [releasing, setReleasing] = useState<string | null>(null);
  const [releaseConfirm, setReleaseConfirm] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListWaNumbers()
      .then((r) => {
        if (!cancelled) setNumbers(r.numbers);
      })
      .catch((err) => {
        if (cancelled) return;
        setNumbers([]);
        setError(err instanceof ApiError ? err.message : t.adminTwilioLoadFailed);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const release = async (phoneNumber: string) => {
    setReleasing(phoneNumber);
    setError(null);
    try {
      await api.adminReleaseOrphanedWaNumber(phoneNumber);
      setNumbers((list) => (list ?? []).filter((n) => n.phoneNumber !== phoneNumber));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.adminWaNumberReleaseFailed);
    } finally {
      setReleasing(null);
    }
  };

  return (
    <div className="twilio-page">
      <p className="muted twilio-intro">{t.adminTwilioIntro}</p>
      {error && <div className="error-banner">{error}</div>}
      {numbers === null && <p className="muted">{t.loading}</p>}
      {numbers !== null && numbers.length === 0 && !error && <p className="muted">{t.adminTwilioEmpty}</p>}

      <div className="twilio-list">
        {(numbers ?? []).map((n) => {
          const agentUi = n.assignment ? getAgentUIIfKnown(n.assignment.agentType) : undefined;
          const agentName = agentUi ? adminAgentTypeName(agentUi, t) : n.assignment?.agentType;
          return (
            <div key={n.phoneNumber} className={`card twilio-card twilio-card-${n.status}`}>
              <div className="twilio-card-head">
                <span className="twilio-card-title" dir="ltr">
                  {n.phoneNumber}
                </span>
                <span className={STATUS_BADGE[n.status]}>{t.adminTwilioStatus[n.status]}</span>
              </div>

              {n.assignment && (
                <button
                  className="twilio-card-owner"
                  disabled={!canOpenAgent}
                  style={canOpenAgent ? undefined : { cursor: 'default' }}
                  onClick={() => onOpenAgent(n.assignment!.accountantEmail, n.assignment!.agentType)}
                >
                  <span className="twilio-card-field">
                    <span className="muted">{t.adminTwilioAccountant}</span>
                    <span>{n.assignment.accountantName}</span>
                  </span>
                  <span className="twilio-card-field">
                    <span className="muted">{t.adminTwilioAgent}</span>
                    <span>{agentName}</span>
                  </span>
                </button>
              )}

              <div className="twilio-card-foot">
                <span className="muted twilio-card-meta">
                  {n.dateCreated && t.adminTwilioBought(formatTimestamp(n.dateCreated))}
                  {!n.onTwilioAccount && t.adminTwilioNotOnAccount}
                </span>
                {n.status === 'available' && (<Gate permission="wa.release">
                  <button
                    className="btn btn-ghost btn-small"
                    disabled={releasing !== null}
                    title={t.adminWaNumberReleaseTitle}
                    onClick={() => setReleaseConfirm(n.phoneNumber)}
                  >
                    {releasing === n.phoneNumber ? (
                      <>
                        <Spinner />
                        {t.adminWaNumberReleasing}
                      </>
                    ) : (
                      t.adminWaNumberRelease
                    )}
                  </button>
                </Gate>)}
              </div>
            </div>
          );
        })}
      </div>

      {releaseConfirm && (
        <ConfirmModal
          title={t.adminWaNumberRelease}
          note={t.adminWaNumberReleaseConfirm(releaseConfirm)}
          confirmLabel={t.adminWaNumberRelease}
          danger
          onConfirm={() => {
            const phoneNumber = releaseConfirm;
            setReleaseConfirm(null);
            void release(phoneNumber);
          }}
          onClose={() => setReleaseConfirm(null)}
        />
      )}
    </div>
  );
}
