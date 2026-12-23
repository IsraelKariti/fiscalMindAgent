import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { NextScheduled } from '../api';
import { formatTimestamp } from '../format';
import { useT } from '../i18n';
import { resumeTiming } from './pausedView';

interface Props {
  /**
   * The paused client's preserved message, straight from the client read (not a
   * copy made when the modal opened): a refresh that replaces the draft shows
   * its new text here.
   */
  message: NextScheduled;
  /** Resumes the client. Called once, after the viewer confirmed the wording on screen. */
  onConfirm: () => void;
  onClose: () => void;
}

/** How often the open modal looks at the clock, to notice the planned time passing. */
const CLOCK_TICK_MS = 5_000;

/**
 * Shown before every resume of a paused client that has a preserved message
 * (openspec `conversation-pause`): the timeline hides that message while the
 * client is paused, so this is where the viewer reads the text and learns when
 * it goes out — at its planned time, immediately, or after the admin's approval.
 */
export function ResumePreviewModal({ message, onConfirm, onClose }: Props) {
  const { t } = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  const timingAt = (at: number) =>
    resumeTiming({ scheduledFor: message.scheduledFor, reviewPending: message.reviewPending, now: at });
  const timing = timingAt(now);
  const when = formatTimestamp(message.scheduledFor);

  const confirm = () => {
    // The wording on screen may be up to one tick old. A press confirms only
    // what the viewer read: when the planned time passed meanwhile, show the
    // "sent immediately" wording and wait for a press under it.
    const at = Date.now();
    if (timingAt(at) !== timing) {
      setNow(at);
      return;
    }
    onClose();
    onConfirm();
  };

  // Portaled to <body>: ancestor cards have backdrop-filter/animated transforms,
  // which re-anchor position:fixed to the card instead of the viewport.
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal modal-confirm modal-resume-preview" onClick={(e) => e.stopPropagation()}>
        <h2>{t.resumePreviewTitle}</h2>
        <div className="resume-preview-label muted">{t.resumePreviewMessageLabel}</div>
        <div className="bubble bubble-scheduled resume-preview-message">
          {message.body ? (
            <>
              {message.channel === 'email' && message.subject && (
                <div className="bubble-subject" dir="auto">{message.subject}</div>
              )}
              <div className="bubble-body" dir="auto">{message.body}</div>
            </>
          ) : (
            <div className="muted">{t.resumePreviewUnavailable}</div>
          )}
        </div>
        {timing === 'scheduled' && (
          <div className="resume-preview-timing">
            <svg className="scheduled-clock" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>{t.resumePreviewScheduled(when)}</span>
          </div>
        )}
        {timing === 'send_now' && (
          <div className="resume-preview-timing resume-preview-warning" role="alert">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
              <path d="M12 9v4M12 17h.01" />
            </svg>
            <span>{t.resumePreviewPastDue(when)}</span>
          </div>
        )}
        {timing === 'awaiting_approval' && (
          <div className="resume-preview-timing">
            <span className="badge badge-pending review-pending-badge">{t.reviewWaitBadge}</span>
            <span>{t.resumePreviewAwaiting}</span>
          </div>
        )}
        <div className="btn-row modal-actions">
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            {t.cancel}
          </button>
          <button className="btn btn-primary" type="button" onClick={confirm} autoFocus>
            {timing === 'send_now' ? t.resumePastDueConfirm : t.resumeSchedule}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
