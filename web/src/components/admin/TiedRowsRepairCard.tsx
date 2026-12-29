import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type TiedRowsRepairState } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { formatTimestamp } from '../../format';
import { useT } from '../../i18n';
import { ConfirmModal } from '../ConfirmModal';

/** How often the card asks for the progress while a repair runs. */
const POLL_MS = 4000;

/**
 * The admin's one-press repair of rows that have a file attached and were
 * never checked (openspec `tied-rows-repair`), on the platform settings page.
 * It shows how many rows a press would check, asks for a confirm in an in-app
 * modal, then shows the progress of the background run and its final counts.
 * Counts only: each client's trace holds the detail.
 */
export function TiedRowsRepairCard() {
  const { t } = useT();
  const { can } = useViewer();
  const [repair, setRepair] = useState<TiedRowsRepairState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try {
      setRepair(await api.adminGetTiedRowsRepair());
      setNotice(null);
    } catch {
      setNotice(t.tiedRowsRepairLoadFailed);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  // While a repair runs the card follows it; it stops asking when the run ends.
  const running = repair?.state?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  const start = async () => {
    setStarting(true);
    setNotice(null);
    try {
      setRepair(await api.adminStartTiedRowsRepair());
    } catch (err) {
      const refused = err instanceof ApiError && err.code ? t.tiedRowsRepairRefused[err.code] : undefined;
      setNotice(refused ?? t.tiedRowsRepairStartFailed);
      void load();
    } finally {
      setStarting(false);
    }
  };

  const run = repair?.state ?? null;
  const candidates = repair?.candidates ?? null;
  const nothing = candidates !== null && candidates.rows === 0;

  return (
    <div className="settings-section">
      <h3>{t.tiedRowsRepairTitle}</h3>
      <p className="muted">{t.tiedRowsRepairDesc}</p>
      {!repair && !notice && <p className="muted">{t.loading}</p>}
      {repair && candidates && (
        <>
          {running && run ? (
            <p>{t.tiedRowsRepairRunning(run.handled, run.total)}</p>
          ) : (
            <p>{nothing ? t.tiedRowsRepairNothing : t.tiedRowsRepairPreview(candidates.rows, candidates.clients)}</p>
          )}
          <Gate permission="settings.tied_rows_repair">
            <div className="btn-row">
              <button className="btn btn-primary" type="button" disabled={running || starting || nothing} onClick={() => setConfirmOpen(true)}>
                {t.tiedRowsRepairStart}
              </button>
            </div>
          </Gate>
        </>
      )}
      {notice && <div className="error-banner">{notice}</div>}
      {run && !running && (
        <div style={{ marginTop: 12 }}>
          <p className="muted">{t.tiedRowsRepairLastRun(formatTimestamp(run.finishedAt ?? run.startedAt), run.startedBy.name)}</p>
          {run.status === 'done' ? (
            <div className="ok-banner">{t.tiedRowsRepairDone}</div>
          ) : (
            <div className="error-banner">{t.tiedRowsRepairStopped[run.stopReason ?? 'error'] ?? t.tiedRowsRepairStopped['error']}</div>
          )}
          <p className="muted">{t.tiedRowsRepairHandled(run.handled, run.total)}</p>
        </div>
      )}
      {run && (
        <ul className="tax-advisor-backfill-counts" style={{ marginTop: 8 }}>
          {(
            [
              [run.clients, t.tiedRowsRepairClients],
              [run.approved, t.tiedRowsRepairApproved],
              [run.reopened, t.tiedRowsRepairReopened],
              [run.stalled, t.tiedRowsRepairStalled],
              [run.failed, t.tiedRowsRepairFailed],
              [run.skipped, t.tiedRowsRepairSkipped],
            ] as const
          ).map(([count, label]) => (
            <li key={label}>
              <strong>{count}</strong>
              {label}
            </li>
          ))}
        </ul>
      )}
      {run && !running && <p className="muted">{t.tiedRowsRepairSettledNote}</p>}

      {confirmOpen && candidates && (
        <ConfirmModal
          title={t.tiedRowsRepairConfirmTitle}
          note={t.tiedRowsRepairConfirmNote(candidates.rows, candidates.clients)}
          confirmLabel={t.tiedRowsRepairStart}
          onConfirm={() => void start()}
          onClose={() => setConfirmOpen(false)}
        />
      )}
    </div>
  );
}
