import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  api,
  ApiError,
  type AdminConversation,
  type AdminConversationMessage,
  type AdminConversationStep,
  type ClientFile,
  type Message,
  type GoalStatus,
  type LlmCallSummary,
  type MessageChannel,
  type NextScheduled,
} from '../api';
import { formatFileSize, formatTimestamp, formatUsd, humanizePurpose, LOCALE } from '../format';
import { useT } from '../i18n';
import { useViewer, useWorkspaceApi } from '../agents/ApiContext';
import { previewKind } from './attachmentPreview';
import { pdfThumbnail } from './pdfThumbnail';
import { CallDetailModal } from './admin/AdminLlmCalls';
import { stepGlyph, stepKind, toolRefusalOf } from './stepGlyph';
import { ConfirmModal } from './ConfirmModal';
import { FileViewModal } from './FileViewModal';
import { pausedLine } from './pausedView';
import { ResumePreviewModal } from './ResumePreviewModal';
import { enclosingFileIds, groupByFile, isFailedTraceRow, type FileBlock, type HeldSteps } from './fileBlocks';
import { groupByMessageAndRun, holdAdapterSteps, type BlockedRow, type MessageBlock, type RunBlock, type TraceLinks } from './stepBlocks';
import { fileOriginSelector, fileOriginTargets } from './fileOrigin';
import { isAccountantEmailStep } from './stepLink';
import { StepDetailModal, gateReasonOf, gateResultOf } from './StepDetailModal';
import { SendNowModal } from './SendNowModal';
import { mergeTrace, summaryKeys, type TraceEntry } from './timelineRows';
import { fullPriceInputTokens } from './tokens';
import { childPagesShort } from './childPages';
import { processingInputsOf, showHeaderPause, type TurnActivity } from './turnActivity';
import { Gate } from '../agents/Gate';

type ChannelFilter = 'all' | MessageChannel;

// "Re: X" is the same thread title as "X" — ignore reply/forward prefixes when
// deciding whether a message actually renamed the thread.
function subjectKey(subject: string): string {
  return subject.replace(/^(\s*(re|fwd?)\s*:\s*)+/i, '').trim().toLowerCase();
}

// Tiny unlinked images are almost always signature logos / social icons that
// arrived with an explicit `attachment` disposition (ingestion already drops
// the inline-referenced ones). Hide them from the conversation only — they
// stay listed in the Documents tab's files card.
const SIGNATURE_IMAGE_MAX_BYTES = 20 * 1024;

function isTimelineAttachment(file: ClientFile): boolean {
  if (!file.content_type.startsWith('image/')) return true;
  if (file.client_document_id) return true;
  return Number(file.size_bytes) >= SIGNATURE_IMAGE_MAX_BYTES;
}

// WhatsApp media carries no real filename — ingestion synthesizes
// "whatsapp-media-<yyyymmdd-hhmmss>[-N].ext", which means nothing to the accountant.
function hasSyntheticName(file: ClientFile): boolean {
  return /^whatsapp-media-[\d-]+\./.test(file.filename);
}

// Five independent toggles (LLM calls / planner calls / code steps / costs /
// by file), each remembered per browser. The costs toggle (openspec
// `admin-llm-call-costs`) and the by file toggle (openspec
// `conversation-file-blocks`) start ON; the others start off. The planner calls
// toggle (openspec `trace-planner-calls-toggle`) shows the planner's call rows
// on their own, with the LLM calls toggle off. The by file toggle is the
// grouped toggle of every kind of block (openspec `conversation-step-blocks`;
// it keeps its first storage key, so an earlier choice survives). It changes
// only WHERE the trace rows show: in the blocks of their file, their client
// message and their planner run, with the adapter steps of a call under the
// call's row — or in the flat time order.
const TRACE_KEYS = {
  calls: 'fm.conversationTrace.calls',
  plannerCalls: 'fm.conversationTrace.plannerCalls',
  steps: 'fm.conversationTrace.steps',
  costs: 'fm.conversationTrace.costs',
  byFile: 'fm.conversationTrace.byFile',
} as const;
type TraceKind = keyof typeof TRACE_KEYS;
const TRACE_DEFAULTS: Record<TraceKind, boolean> = { calls: false, plannerCalls: false, steps: false, costs: true, byFile: true };

function readTraceToggle(kind: TraceKind): boolean {
  try {
    const stored = localStorage.getItem(TRACE_KEYS[kind]);
    return stored === null ? TRACE_DEFAULTS[kind] : stored === '1';
  } catch {
    return TRACE_DEFAULTS[kind];
  }
}

/**
 * An LLM call: its stage name in a clickable chip, plus the file it read when
 * it read one (splitting, classification, extraction — openspec
 * `conversation-trace`); the click opens the call's drill-down (metadata,
 * system prompt, history, query, answer). The numbers live in the chip's tooltip;
 * with the costs toggle on, the call-time cost also sits in a pill to the right
 * of the chip (openspec `admin-llm-call-costs`).
 */
function CallChip({
  call,
  files,
  showCost,
  heldSteps,
}: {
  call: LlmCallSummary;
  files: StepFilesProps;
  showCost: boolean;
  /** The adapter steps the call's row holds (openspec `conversation-step-blocks`); none with the grouped toggle off. */
  heldSteps: readonly StepTraceRow[];
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  // The held steps start hidden; the control beside the chip shows and hides them.
  const [showHeld, setShowHeld] = useState(false);
  const heldWarning = heldSteps.some(isFailedTraceRow);
  // The human label; the technical stage key lives inside the modal.
  const label = t.llmPurposeLabels[call.purpose] ?? humanizePurpose(call.purpose);
  // The file's label as its attachment chip shows it (display name, split page
  // range); the stored name when the timeline no longer has the file; nothing
  // for a call that read no file or a row older than the file column.
  const file = call.clientFileId ? files.byId.get(call.clientFileId) : undefined;
  const fileLabel = file ? files.attachmentLabel(file) : (call.clientFileName ?? null);
  // The file label leads the tooltip too: the chip clips a long one.
  // Each part sits between the Unicode marks U+2068 and U+2069, so it keeps its
  // own text direction: without them the Hebrew date splits inside the
  // left-to-right line and its day number lands at the far end.
  const tooltip = [
    ...(fileLabel ? [fileLabel] : []),
    formatTimestamp(call.createdAt),
    call.model,
    `${fullPriceInputTokens(call).toLocaleString(LOCALE)}/${call.outputTokens.toLocaleString(LOCALE)} tok`,
    call.cost === null ? '—' : formatUsd(call.cost),
    ...(call.error ? [call.error] : []),
  ]
    .map((part) => `⁨${part}⁩`)
    .join(' · ');
  return (
    <li className="timeline-trace timeline-trace-call" dir="ltr">
      <button
        type="button"
        className={`timeline-trace-chip ${call.status === 'error' ? 'timeline-trace-chip-error' : ''}`}
        title={tooltip}
        onClick={() => setOpen(true)}
      >
        <span className="timeline-trace-icon" title={t.llmCallKindLabel}>🤖</span>
        <span dir="ltr">{label}</span>
        {fileLabel && (
          <>
            <span className="muted" aria-hidden="true">·</span>
            <span className="timeline-trace-chip-file" dir="auto">{fileLabel}</span>
          </>
        )}
      </button>
      {showCost &&
        (call.cost === null ? (
          <span className="timeline-trace-cost timeline-trace-cost-unpriced" dir="ltr" title={t.conversationTraceCostUnpriced}>
            —
          </span>
        ) : (
          <span className="timeline-trace-cost mono" dir="ltr" title={t.conversationTraceCostTitle}>
            {formatUsd(call.cost)}
          </span>
        ))}
      {/* Its own button: it never opens the call's modal. */}
      {heldSteps.length > 0 && (
        <button
          type="button"
          className={`timeline-trace-adapter ${heldWarning ? 'timeline-trace-adapter-warning' : ''}`}
          aria-expanded={showHeld}
          aria-label={`${t.callAdapterSteps}: ${heldSteps.length}`}
          title={t.callAdapterSteps}
          onClick={() => setShowHeld((shown) => !shown)}
        >
          {icon.adapter}
          <span className="mono">{heldSteps.length}</span>
          {heldWarning && icon.warning}
        </button>
      )}
      {showHeld && heldSteps.length > 0 && (
        <ol className="timeline-trace-held">
          {heldSteps.map((held) => (
            <StepRow key={held.step.id} step={held.step} files={files} />
          ))}
        </ol>
      )}
      {open && <CallDetailModal callId={call.id} onClose={() => setOpen(false)} />}
    </li>
  );
}

/**
 * What a trace row needs from the client's files: a step row lists the files a
 * split step produced (openspec `file-splitting`); a call chip names the file
 * the call read (openspec `conversation-trace`).
 */
interface StepFilesProps {
  /** Every file of the client by id. */
  byId: Map<string, ClientFile>;
  /** Children cut out of a parent file, keyed by parent id, in page order. */
  childrenByParent: Map<string, ClientFile[]>;
  attachmentLabel: (file: ClientFile) => string;
  onOpenFile: (file: ClientFile) => void;
  /** The file whose chip a "show in conversation" request is highlighting (openspec `file-origin-jump`); null when none. */
  highlightedFileId: string | null;
}

/** What a trace row needs to draw a discarded draft like the ordinary bubbles around it. */
interface DraftRowProps {
  showChannelBadge: boolean;
  channelLabel: (channel: MessageChannel) => string;
}

type StepTraceRow = Extract<TraceEntry, { kind: 'step' }>;
const NO_HELD_STEPS: readonly StepTraceRow[] = [];
const NO_HELD: HeldSteps = new Map();

const traceRowKey = (entry: TraceEntry): string =>
  `${entry.kind}-${entry.kind === 'call' ? entry.call.id : entry.kind === 'draft' ? entry.message.id : entry.step.id}`;

function TraceRow({
  entry,
  files,
  draft,
  showCost,
  held,
}: {
  entry: TraceEntry;
  files: StepFilesProps;
  draft: DraftRowProps;
  showCost: boolean;
  /** The adapter steps each shown call holds under its row, by call id. */
  held: HeldSteps;
}) {
  if (entry.kind === 'call') return <CallChip call={entry.call} files={files} showCost={showCost} heldSteps={held.get(entry.call.id) ?? NO_HELD_STEPS} />;
  if (entry.kind === 'draft') return <DiscardedDraftRow message={entry.message} {...draft} />;
  return <StepRow step={entry.step} files={files} />;
}

/**
 * A draft a re-plan threw away (openspec `conversation-trace`, "Discarded
 * drafts are shown with the LLM calls"): a greyed outbound bubble at the time
 * the draft was written, with its text and a "discarded draft" badge. It
 * offers no action — the live scheduled bubble keeps approve / send now /
 * regenerate / pause.
 */
function DiscardedDraftRow({ message: m, showChannelBadge, channelLabel }: { message: AdminConversationMessage } & DraftRowProps) {
  const { t } = useT();
  return (
    <li className="timeline-item outbound discarded">
      <div className="timeline-meta">
        {showChannelBadge && <span className={`channel-badge channel-${m.channel}`}>{channelLabel(m.channel)}</span>}
        <span className="muted">{formatTimestamp(m.createdAt)}</span>
        <span className="badge badge-neutral discarded-draft-badge">{t.adminMsgStatusDiscarded}</span>
      </div>
      <div className="bubble bubble-discarded">
        {m.channel === 'email' && m.subject !== '' && <div className="bubble-subject" dir="auto">{m.subject}</div>}
        <div className="bubble-body" dir="auto">{m.body}</div>
        {m.reasoning && (
          <div className="bubble-reasoning muted" dir="auto">
            {t.reviewReasoningLabel}: {m.reasoning}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * One audited code step. Every row is a button that opens the step detail
 * modal: what the step did (document names, evidence, channel, times) and,
 * for a gate row, its check list (✓ / ✗ per check).
 */
function StepRow({ step: s, files }: { step: AdminConversationStep; files: StepFilesProps }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const result = gateResultOf(s);
  // A tool call the code refused: a red pill says so, and the reason comes without its "refused: " prefix.
  const refusal = toolRefusalOf(s);
  const reason = refusal !== null ? refusal || null : gateReasonOf(s);
  // A turn summary (`validate_message`) says which of its checks no other row of the turn shows.
  const keys = summaryKeys(s);
  // A platform email to the accountant (openspec `conversation-trace`) shows
  // an envelope and its subject in the muted slot; a refused one is a warning row.
  const accountantEmail = isAccountantEmailStep(s);
  // Tool-call steps, code-only steps and checks each have their own mark (stepGlyph.ts).
  const glyph = stepGlyph(s, accountantEmail);
  const subject = accountantEmail && typeof s.detail['subject'] === 'string' ? (s.detail['subject'] as string) : null;
  // The split step that cut a file lists the files it produced — they are the
  // step's result, not something the client sent. A run that cut nothing
  // (rejected answer, one document) shows no chips. The same for the step in
  // which code cut a downloaded fund file by fund (openspec `file-splitting`):
  // `classify_fetched_file`, and `document_fetch.file_split` on older downloads.
  const cutsFile = s.action === 'validate_file_split' || s.action === 'document_fetch.file_split' || s.action === 'classify_fetched_file';
  const children = cutsFile && s.detail.cut === true && s.targetId ? (files.childrenByParent.get(s.targetId) ?? []) : [];
  return (
    <li
      className={`timeline-trace timeline-trace-step ${s.severity === 'critical' ? 'timeline-trace-critical' : s.severity === 'warning' || refusal !== null ? 'timeline-trace-warning' : ''}`}
      dir="ltr"
    >
      <button type="button" className="timeline-trace-gate" aria-label={`${t.gateModalOpen}: ${s.action}`} onClick={() => setOpen(true)}>
        {/* The icon says what kind of row this is; its tooltip says it in words. */}
        <span className="timeline-trace-icon" title={t.stepKindLabels[stepKind(s, accountantEmail)]}>{glyph}</span>
        {/* Hidden inside a planner run block: the block's top line carries the time, and the step modal the exact one. */}
        <span className="muted timeline-trace-time" dir="rtl">{formatTimestamp(s.occurredAt)}</span>
        <span className="mono">{s.action}</span>
        {result !== null && <span className={`badge ${result ? 'badge-success' : 'badge-danger'}`}>result: {String(result)}</span>}
        {keys.length > 0 && (
          <span className="muted mono timeline-trace-keys" title={t.turnSummaryKeysTitle}>
            {keys.join(' · ')}
          </span>
        )}
        {refusal !== null && (
          <span className="badge badge-danger" title={t.toolStepRefusedTitle}>
            refused
          </span>
        )}
        {reason && <span className="muted timeline-trace-reason">{reason}</span>}
        {subject && (
          <span className="muted timeline-trace-reason" dir="auto">
            {subject}
          </span>
        )}
      </button>
      {children.length > 0 && (
        <div className="bubble-attachments timeline-trace-attachments">
          {children.map((file) => (
            <AttachmentChip
              key={file.id}
              file={file}
              label={files.attachmentLabel(file)}
              onOpen={files.onOpenFile}
              highlighted={files.highlightedFileId === file.id}
            />
          ))}
        </div>
      )}
      {open && <StepDetailModal step={s} onClose={() => setOpen(false)} />}
    </li>
  );
}

/**
 * One file's block (openspec `conversation-file-blocks`): every trace row of
 * one received file in one card, in time order, with the blocks of the parts
 * cut out of it inside. The top line is the open/close control (no separate
 * expand button); the open-file control beside it is its own button, so it
 * never toggles the block. A part's block looks different from an original's
 * (its own colour, a dashed border, a scissors icon) so the two levels are
 * told apart without reading the labels.
 */
/**
 * The top line of a block of the trace — a file's, a client message's or a
 * planner run's: the open/close control (no separate expand button), with
 * the block's icon, its label, the warning mark when a row inside failed and
 * the time of the block's earliest row.
 */
function BlockTop({
  open,
  onToggle,
  glyph,
  label,
  note,
  failed,
  at,
}: {
  open: boolean;
  onToggle: () => void;
  glyph: ReactNode;
  label: string;
  /** A short text after the label: how a planner run ended. */
  note?: string | null;
  failed: boolean;
  at: number;
}) {
  const { t } = useT();
  return (
    <button type="button" className="timeline-file-block-toggle" aria-expanded={open} onClick={onToggle}>
      <span className={`timeline-file-block-chevron ${open ? '' : 'timeline-file-block-chevron-closed'}`}>{icon.chevron}</span>
      <span className="timeline-file-block-icon">{glyph}</span>
      <span className="timeline-file-block-name" dir="auto">
        {label}
      </span>
      {note && (
        <span className="timeline-block-note muted" dir="auto">
          {note}
        </span>
      )}
      {failed && (
        <span className="timeline-file-block-failed">
          {icon.warning}
          {t.fileBlockFailed}
        </span>
      )}
      <span className="timeline-file-block-time muted">{formatTimestamp(new Date(at).toISOString())}</span>
    </button>
  );
}

/** What every block of the trace needs to draw its rows and to open and close. */
interface BlockRowProps {
  files: StepFilesProps;
  draft: DraftRowProps;
  showCost: boolean;
  held: HeldSteps;
  /** The keys of the closed blocks: a file's id, `message:<id>`, `run:<id>`. */
  closed: ReadonlySet<string>;
  onToggle: (key: string) => void;
}

/**
 * One client message's block (openspec `conversation-step-blocks`): the rows
 * of that message's injection screen in one card, directly under the
 * message's bubble.
 */
function MessageBlockRow({ block, files, draft, showCost, held, closed, onToggle }: { block: MessageBlock } & BlockRowProps) {
  const { t } = useT();
  const key = `message:${block.messageId}`;
  const open = !closed.has(key);
  return (
    <li className="timeline-file-block timeline-block-message" data-message-block={block.messageId}>
      <div className="timeline-file-block-card" role="group" aria-label={t.messageBlockLabel}>
        <div className="timeline-file-block-top">
          <BlockTop open={open} onToggle={() => onToggle(key)} glyph={icon.shield} label={t.messageBlockLabel} failed={block.failed} at={block.at} />
        </div>
        {open && (
          <ol className="timeline-file-block-rows">
            {block.items.map((item) => (
              <TraceRow key={traceRowKey(item)} entry={item} files={files} draft={draft} showCost={showCost} held={held} />
            ))}
          </ol>
        )}
      </div>
    </li>
  );
}

/**
 * One planner run's block (openspec `conversation-step-blocks`): the run's
 * planner call, the check of every turn, its tool calls, the state changes it
 * wrote, `conclude` and a draft of the run that was thrown away, in time
 * order. The top line says how the run ended; a small line names each turn
 * when the run took more than one.
 */
function RunBlockRow({ block, files, draft, showCost, held, closed, onToggle }: { block: RunBlock } & BlockRowProps) {
  const { t } = useT();
  const key = `run:${block.runId}`;
  const open = !closed.has(key);
  return (
    <li className="timeline-file-block timeline-block-run" data-run-block={block.runId}>
      <div className="timeline-file-block-card" role="group" aria-label={t.runBlockLabel}>
        <div className="timeline-file-block-top">
          <BlockTop open={open} onToggle={() => onToggle(key)} glyph={icon.run} label={t.runBlockLabel} note={block.outcome} failed={block.failed} at={block.at} />
        </div>
        {open && (
          <ol className="timeline-file-block-rows">
            {block.items.map((item) =>
              item.kind === 'turnLine' ? (
                <li key={`turn-${item.turn}`} className="timeline-block-turn muted">
                  {t.runBlockTurn} {item.turn}
                </li>
              ) : (
                <TraceRow key={traceRowKey(item)} entry={item} files={files} draft={draft} showCost={showCost} held={held} />
              ),
            )}
          </ol>
        )}
      </div>
    </li>
  );
}

function FileBlockRow({ block, files, draft, showCost, held, closed, onToggle }: { block: FileBlock } & BlockRowProps) {
  const { t } = useT();
  const { file } = block;
  const open = !closed.has(file.id);
  const part = file.parent_file_id != null;
  const label = files.attachmentLabel(file);
  const canOpenFile = useViewer().can('see.files');
  return (
    <li className={`timeline-file-block ${part ? 'timeline-file-block-part' : ''}`} data-file-block={file.id}>
      <div className="timeline-file-block-card" role="group" aria-label={label}>
        <div className="timeline-file-block-top">
          <BlockTop open={open} onToggle={() => onToggle(file.id)} glyph={part ? icon.scissors : icon.file} label={label} failed={block.failed} at={block.at} />
          {canOpenFile && (
            <Gate permission="see.files">
            <button
              type="button"
              className="timeline-file-block-open"
              title={t.fileBlockOpenFile}
              aria-label={`${t.fileBlockOpenFile}: ${label}`}
              onClick={() => files.onOpenFile(file)}
            >
              {icon.external}
            </button>
            </Gate>
          )}
        </div>
        {open && (
          <ol className="timeline-file-block-rows">
            {block.items.map((item) =>
              item.kind === 'fileBlock' ? (
                <FileBlockRow key={`block-${item.file.id}`} block={item} files={files} draft={draft} showCost={showCost} held={held} closed={closed} onToggle={onToggle} />
              ) : (
                <TraceRow key={traceRowKey(item)} entry={item} files={files} draft={draft} showCost={showCost} held={held} />
              ),
            )}
          </ol>
        )}
      </div>
    </li>
  );
}

/**
 * The picture inside an attachment chip (openspec `conversation-attachments`):
 * the image itself, or the first page of a PDF drawn in the browser. Nothing is
 * fetched until the chip is near the visible part of the timeline, and a
 * thumbnail that cannot be produced reports `onUnavailable` so the chip falls
 * back to its icon-only look. The box is reserved at a fixed size from the
 * first paint, so a finished thumbnail never moves the timeline.
 */
function AttachmentThumbnail({ file, label, onUnavailable }: { file: ClientFile; label: string; onUnavailable: () => void }) {
  const api = useWorkspaceApi();
  const kind = previewKind(file);
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      // One viewport of margin, so the picture is usually ready before it scrolls in.
      { rootMargin: '100% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near || !kind) return;
    let cancelled = false;
    void api
      .fileViewUrl(file.client_id, file.id)
      .then((url) => (kind === 'pdf' ? pdfThumbnail(file.id, url) : url))
      .then((result) => {
        if (cancelled) return;
        if (result) setSrc(result);
        else onUnavailable();
      })
      .catch(() => {
        if (!cancelled) onUnavailable();
      });
    return () => {
      cancelled = true;
    };
    // onUnavailable is a stable setter from the chip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, kind, api, file.client_id, file.id]);

  return (
    <span ref={ref} className={`attachment-chip-preview ${src ? '' : 'attachment-chip-preview-loading'}`}>
      {src && <img src={src} alt={label} draggable={false} onError={onUnavailable} />}
    </span>
  );
}

/** One received file as a clickable chip: in a message bubble, or under the split step that produced it. */
function AttachmentChip({
  file,
  label,
  onOpen,
  highlighted = false,
}: {
  file: ClientFile;
  label: string;
  onOpen: (file: ClientFile) => void;
  /** A "show in conversation" request landed on this chip (openspec `file-origin-jump`): a short glow. */
  highlighted?: boolean;
}) {
  const { t } = useT();
  // False once a thumbnail could not be produced: the chip then keeps the
  // icon-only look of a file that never had one.
  const [previewOk, setPreviewable] = useState(() => previewKind(file) !== null);
  const unavailable = useCallback(() => setPreviewable(false), []);
  // Without the files permission (openspec `granular-permissions`) the chip
  // names the file only: no thumbnail is fetched and the file does not open.
  const canOpen = useViewer().can('see.files');
  const previewable = previewOk && canOpen;
  const danger = file.analysis?.injection_suspected || file.analysis_status === 'blocked';
  return (
    <Gate permission="see.files" shownAlways>
    <button
      type="button"
      className={`attachment-chip ${previewable ? 'attachment-chip-card' : ''} ${danger ? 'attachment-chip-danger' : ''} ${highlighted ? 'highlighted' : ''}`}
      data-file-id={file.id}
      title={
        file.analysis_status === 'blocked'
          ? t.analysisBlockedTitle
          : file.analysis?.injection_suspected
            ? t.analysisSuspiciousTitle
            : file.analysis_status === 'split'
              ? t.analysisSplitTitle
              : file.filename
      }
      disabled={!canOpen}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(file);
      }}
    >
      {previewable && <AttachmentThumbnail file={file} label={label} onUnavailable={unavailable} />}
      <span className="attachment-chip-line">
        <span className="attachment-chip-icon">{file.content_type.startsWith('image/') ? icon.image : icon.file}</span>
        <span className="attachment-chip-name">{label}</span>
        <span className="attachment-chip-size">{formatFileSize(file.size_bytes)}</span>
      </span>
    </button>
    </Gate>
  );
}

const icon = {
  // A client message's block: the screen of the message.
  shield: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  // A planner run's block: one step leading to the next.
  run: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <path d="M7 11v4a2 2 0 0 0 2 2h4" />
      <rect x="13" y="13" width="8" height="8" rx="2" />
    </svg>
  ),
  // The adapter steps a call row holds.
  adapter: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 7h-9M14 17H5" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </svg>
  ),
  chevron: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
  scissors: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" />
    </svg>
  ),
  warning: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  ),
  external: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  ),
  copy: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  ),
  check: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  ),
  pause: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M10 5v14M15 5v14" />
    </svg>
  ),
  mail: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  ),
  image: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  ),
  file: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  ),
  whatsapp: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
    </svg>
  ),
};

export function Timeline({
  messages,
  files = [],
  nextScheduled,
  goalStatus,
  paused,
  overdueStopped = false,
  declined = false,
  activity = null,
  waitingReason = null,
  failedReason = null,
  waitingFor = null,
  onOpenQuestions,
  onSendNow,
  onTogglePause,
  onRetryDraft,
  onRetrySend,
  channels,
  hideStatusFooter = false,
  readOnly = false,
  clientId,
  focusedMessageId = null,
  focusedFileId = null,
  onFocusedMessageShown,
}: {
  messages: Message[];
  /** Scroll to this message and highlight it briefly (openspec `chat-stated-cost`); the caller clears it through onFocusedMessageShown. */
  focusedMessageId?: string | null;
  /**
   * Scroll to the place this file was created and highlight it briefly
   * (openspec `file-origin-jump`); the caller clears it through onFocusedMessageShown.
   */
  focusedFileId?: string | null;
  onFocusedMessageShown?: () => void;
  /**
   * Enables the admin-only LLM trace toggle (calls + audited code steps woven
   * between the messages). Only shown to an admin viewer (ViewerProvider); the
   * data comes from the admin-gated conversation endpoint.
   */
  clientId?: string;
  /** The client's stored files; each carries message_id, linking it to the message it arrived (or was sent) on. */
  files?: ClientFile[];
  nextScheduled: NextScheduled | null;
  goalStatus: GoalStatus;
  /** True while the agent's outreach to this client is paused. */
  paused: boolean;
  /** Doc collector: the pause is because the collection due date passed — swap the paused copy for the handed-off copy. */
  overdueStopped?: boolean;
  /** The pause is because the client declined the WhatsApp collection (openspec `client-decline`) — its own handed-off copy. */
  declined?: boolean;
  /**
   * What the agent is doing (openspec `turn-activity-states`): 'processing' /
   * 'drafting' get their placeholder, 'stuck' / 'failed' the notice with Retry,
   * 'held' the calm outage notice; 'waiting', 'idle' and null show nothing here.
   * A paused client with a held first draft (openspec `first-message-approval`)
   * resolves to 'drafting', so its placeholder shows instead of the paused notice.
   */
  activity?: TurnActivity;
  /** The agent's own reason for a chosen wait (activity 'chosen_wait', openspec `wait-for-team-answer`). */
  waitingReason?: string | null;
  /** Why a fixed message could not go out (openspec `weekly-reminder`); null for a failed planner run. */
  failedReason?: string | null;
  /** The addressee of the open team question, when one is open: the waiting notice names them. */
  waitingFor?: string | null;
  /** Opens the questions tab from the waiting notice. */
  onOpenQuestions?: () => void;
  onSendNow: () => Promise<void>;
  onTogglePause: (paused: boolean) => Promise<void>;
  onRetryDraft: () => Promise<void>;
  /** Re-fires a scheduled send whose attempt failed (nextScheduled.sendFailedAt), keeping the same draft. */
  onRetrySend: () => Promise<void>;
  /**
   * The channels the agent type speaks (AgentTypeUI.channels). Single-channel
   * agents get no channel filter and no per-message channel badges — there is
   * nothing to tell apart.
   */
  channels: readonly MessageChannel[];
  /** Goal-less agents (customer service) pass goalStatus="complete" just to mute the scheduling UI — hide its footer too. */
  hideStatusFooter?: boolean;
  /**
   * A deleted client under admin view-as (openspec `soft-delete-clients`): the
   * thread shows as recorded, with no action button and none of the
   * "drafting…" / retry placeholders. A paused one keeps its paused line,
   * without Resume (openspec `conversation-pause`).
   */
  readOnly?: boolean;
}) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [confirmingSendNow, setConfirmingSendNow] = useState(false);
  // Resume of a client with a preserved message: the modal shows its text and
  // timing first, and only its confirm resumes (openspec `conversation-pause`).
  const [previewingResume, setPreviewingResume] = useState(false);
  const [viewingFile, setViewingFile] = useState<ClientFile | null>(null);
  const [pauseBusy, setPauseBusy] = useState(false);
  const [pauseError, setPauseError] = useState<string | null>(null);
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [sendRetryBusy, setSendRetryBusy] = useState(false);
  const [sendRetryError, setSendRetryError] = useState<string | null>(null);
  // A single-channel agent has nothing to filter or badge — the control and the
  // per-message channel badges only exist when the agent speaks several channels.
  const multiChannel = channels.length > 1;
  // Order matters: the segmented control's sliding thumb is positioned by index.
  const channelFilters: readonly ChannelFilter[] = ['all', ...channels];
  const [filter, setFilter] = useState<ChannelFilter>('all');
  const copyResetTimer = useRef<ReturnType<typeof setTimeout>>();
  const bodyRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  // The bubble a focus request highlighted; cleared after a moment.
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  // The chip a "show in conversation" request highlighted (openspec `file-origin-jump`).
  const [highlightedFileId, setHighlightedFileId] = useState<string | null>(null);
  // The element (a CSS selector inside the list) a focus request is still
  // holding in view: the follow pin below keeps re-centering it while the panel
  // settles (trace rows, images), instead of jumping to the latest message.
  // Cleared when the highlight fades.
  const focusHoldRef = useRef<string | null>(null);
  // Scrolls one element of the list to the middle of the panel and holds it
  // there for two seconds; false when the list does not show it.
  const showInView = useCallback((selector: string): boolean => {
    const el = listRef.current?.querySelector<HTMLElement>(selector);
    if (!el) return false;
    // Unpin before scrolling: the follow effect runs right after the focus
    // effects on mount and would otherwise yank the panel to the bottom.
    nearBottomRef.current = false;
    focusHoldRef.current = selector;
    el.scrollIntoView({ block: 'center' });
    window.setTimeout(() => {
      if (focusHoldRef.current === selector) focusHoldRef.current = null;
    }, 2000);
    return true;
  }, []);
  useEffect(() => {
    if (!focusedMessageId) return;
    if (showInView(`#message-${CSS.escape(focusedMessageId)}`)) {
      setHighlightedId(focusedMessageId);
      window.setTimeout(() => setHighlightedId((id) => (id === focusedMessageId ? null : id)), 2000);
    }
    // The caller clears the request (which re-runs this effect with null); the
    // timers above must outlive that re-run, so they are not a cleanup.
    onFocusedMessageShown?.();
  }, [focusedMessageId, onFocusedMessageShown, showInView]);
  // Admin-only LLM trace. The toggle exists only for an admin viewer with a
  // clientId; the accountant never sees it and the endpoint behind it
  // (requireAdmin, checked on the REAL user) refuses their session anyway.
  const { isAdmin, can } = useViewer();
  // Each control that changes the conversation checks its own permission
  // (openspec `granular-permissions`): a limited admin reads every notice and
  // gets only the controls he holds. A deleted client shows none. `can` is true
  // for everyone else, the staff viewer included.
  const canPause = !readOnly && can('ws.conversation.pause');
  const canSend = !readOnly && can('ws.conversation.send');
  const canRedraft = !readOnly && can('ws.conversation.redraft');
  // Approving a draft that waits for the admin is an action of the review screen.
  const canApprove = !readOnly && can('review.approve');
  // The LLM calls and the code steps each have their own permission. With
  // neither, the toggles are not shown and the trace is not requested.
  const canCalls = can('see.llm_calls');
  const canSteps = can('see.code_steps');
  const traceAvailable = isAdmin && clientId !== undefined && (canCalls || canSteps);
  const [callsOn, setShowCalls] = useState<boolean>(() => readTraceToggle('calls'));
  const [plannerCallsOn, setShowPlannerCalls] = useState<boolean>(() => readTraceToggle('plannerCalls'));
  const [stepsOn, setShowSteps] = useState<boolean>(() => readTraceToggle('steps'));
  // A stored choice shows rows only with the permission of those rows.
  const showCalls = callsOn && canCalls;
  const showPlannerCalls = plannerCallsOn && canCalls;
  const showSteps = stepsOn && canSteps;
  const [showCosts, setShowCosts] = useState<boolean>(() => readTraceToggle('costs'));
  const [showByFile, setShowByFile] = useState<boolean>(() => readTraceToggle('byFile'));
  // The blocks the admin closed (openspec `conversation-file-blocks`,
  // `conversation-step-blocks`), by key: a file's id, `message:<id>`, `run:<id>`.
  // View state only: every block is open again when the conversation is reopened.
  const [closedBlocks, setClosedBlocks] = useState<ReadonlySet<string>>(() => new Set());
  const toggleBlock = useCallback((key: string) => {
    setClosedBlocks((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);
  const [trace, setTrace] = useState<AdminConversation | null>(null);
  const [traceError, setTraceError] = useState<string | null>(null);
  // Some call rows are on screen: all of them, or the planner's alone.
  const showAnyCalls = showCalls || showPlannerCalls;
  const traceOn = traceAvailable && (showAnyCalls || showSteps);
  // Fetched for any admin viewer, not only with a trace toggle on: the same
  // payload tells whether the scheduled draft awaits admin review (048), which
  // drives the in-conversation approve button below.
  const loadTrace = useCallback(async () => {
    if (!traceAvailable || !clientId) return;
    try {
      setTrace(await api.adminGetClientConversation(clientId));
      setTraceError(null);
    } catch {
      setTraceError(t.conversationTraceFailed);
    }
  }, [traceAvailable, clientId, t]);
  useEffect(() => {
    if (!traceAvailable || !clientId) {
      setTrace(null);
      return;
    }
    let cancelled = false;
    // Background: this follows every reload of the thread, including the 15s
    // refresh — unmarked, it would keep an admin's view-as session alive forever.
    // (Opening a client is still counted through the client/thread requests.)
    api
      .adminGetClientConversation(clientId, { background: true })
      .then((c) => {
        if (!cancelled) {
          setTrace(c);
          setTraceError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setTraceError(t.conversationTraceFailed);
      });
    return () => {
      cancelled = true;
    };
    // Refetch whenever the thread changes (a new message means new calls/steps).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [traceAvailable, clientId, messages, nextScheduled]);
  // The live draft awaiting admin review, if any (admin viewer only). A replan's
  // discarded draft never counts — the endpoint flags those.
  const pendingReview = useMemo(
    () =>
      nextScheduled && trace
        ? (trace.messages.find((m) => m.direction === 'outbound' && m.reviewStatus === 'pending' && !m.discarded) ?? null)
        : null,
    [trace, nextScheduled],
  );
  // Which approve modal is open. Decided at click time (not render time) so a
  // trace refresh can't flip the modal's wording under the admin's cursor:
  // 'now' = the send time already passed (parked as 'held', or by the clock),
  // so approval sends immediately; 'scheduled' = it will send on schedule.
  const [confirmingApprove, setConfirmingApprove] = useState<'scheduled' | 'now' | null>(null);
  const [approveBusy, setApproveBusy] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  // Id of the draft the server just sent at once (approved past due). Drives a
  // dismissable notice that outlives the scheduled block (which vanishes as
  // soon as the send lands) and clears itself once a different draft is up.
  const [sentNowId, setSentNowId] = useState<string | null>(null);
  const openApproveModal = () => {
    if (!pendingReview || !nextScheduled) return;
    const pastDue = pendingReview.status === 'held' || Date.parse(nextScheduled.scheduledFor) <= Date.now();
    setConfirmingApprove(pastDue ? 'now' : 'scheduled');
  };
  const approveDraft = async () => {
    if (!pendingReview) return;
    const draftId = pendingReview.id;
    setApproveBusy(true);
    setApproveError(null);
    setSentNowId(null);
    try {
      // The server, not the client's guess, says whether it went out at once.
      const { sentImmediately } = await api.adminApproveReviewMessage(draftId);
      if (sentImmediately) setSentNowId(draftId);
      await loadTrace();
    } catch (err) {
      setApproveError(err instanceof ApiError ? err.message : t.reviewActionFailed);
    } finally {
      setApproveBusy(false);
    }
  };
  useEffect(() => {
    if (sentNowId && pendingReview && pendingReview.id !== sentNowId) setSentNowId(null);
  }, [sentNowId, pendingReview]);
  const traceSetters: Record<TraceKind, (on: boolean) => void> = {
    calls: setShowCalls,
    plannerCalls: setShowPlannerCalls,
    steps: setShowSteps,
    costs: setShowCosts,
    byFile: setShowByFile,
  };
  const toggleTrace = (kind: TraceKind, on: boolean) => {
    traceSetters[kind](on);
    try {
      localStorage.setItem(TRACE_KEYS[kind], on ? '1' : '0');
    } catch {
      /* per-viewer convenience only */
    }
  };
  // Whether the user is scrolled near the bottom — sampled on every scroll so the
  // auto-scroll below never yanks someone who is reading older messages.
  const nearBottomRef = useRef(true);

  // The filter only exists when the client actually has (or is about to get)
  // WhatsApp traffic — email-only conversations keep the plain header.
  const hasWhatsApp = messages.some((e) => e.channel === 'whatsapp') || nextScheduled?.channel === 'whatsapp';
  const showChannelFilter = multiChannel && hasWhatsApp;
  const showChannelBadges = multiChannel && hasWhatsApp;
  const visibleMessages = filter === 'all' ? messages : messages.filter((e) => e.channel === filter);
  // The same channel filter on the trace's discarded drafts (its calls and steps
  // carry no channel and always show).
  const visibleTrace = useMemo(
    () => (trace && filter !== 'all' ? { ...trace, messages: trace.messages.filter((m) => m.channel === filter) } : trace),
    [trace, filter],
  );
  // Pausing preserves the draft and its time, but a paused client shows no
  // scheduled bubble: nothing of its preserved message is on the timeline, only
  // the paused line (openspec `conversation-pause`).
  const showScheduled = !paused && nextScheduled !== null && (filter === 'all' || nextScheduled.channel === filter);
  const pausedKind = pausedLine({ paused, goalStatus, activity, overdueStopped, declined });
  // The scheduled send's last attempt threw: the bubble stays (same draft) but
  // flips to error styling with Retry instead of Send now. A paused client has
  // no bubble — its send isn't going anywhere regardless.
  const sendFailed = !paused && nextScheduled?.sendFailedAt != null;
  const channelLabel = (channel: MessageChannel) => (channel === 'whatsapp' ? t.channelWhatsApp : t.channelEmail);

  // Files grouped under the message they arrived on. Chronological, so chip
  // order inside a bubble matches the order the attachments were sent in.
  // A child cut out of a multi-document PDF shares the parent's message_id but
  // was produced by the split step, not sent by the client — it is listed
  // under that step's trace row instead (childrenByParent).
  const filesByMessage = useMemo(() => {
    const map = new Map<string, ClientFile[]>();
    for (const file of files) {
      if (!file.message_id || file.parent_file_id || !isTimelineAttachment(file)) continue;
      const group = map.get(file.message_id);
      if (group) group.push(file);
      else map.set(file.message_id, [file]);
    }
    return map;
  }, [files]);

  const filesById = useMemo(() => new Map(files.map((file) => [file.id, file])), [files]);

  // What the blocks of a client message and of a planner run are built from
  // (openspec `conversation-step-blocks`): every call and step the endpoint
  // sent, the ones a toggle hides included, and which messages the client sent.
  const traceLinks = useMemo<TraceLinks | null>(
    () =>
      trace
        ? {
            calls: new Map(trace.calls.map((call) => [call.id, call])),
            inboundMessageIds: new Set(messages.filter((m) => m.direction === 'inbound').map((m) => m.id)),
            steps: trace.steps,
          }
        : null,
    [trace, messages],
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, ClientFile[]>();
    for (const file of files) {
      if (!file.parent_file_id) continue;
      const group = map.get(file.parent_file_id);
      if (group) group.push(file);
      else map.set(file.parent_file_id, [file]);
    }
    for (const group of map.values()) {
      group.sort((a, b) => (a.page_from ?? 0) - (b.page_from ?? 0) || a.id.localeCompare(b.id));
    }
    return map;
  }, [files]);

  // "Show in conversation" from the documents tab (openspec `file-origin-jump`):
  // land on the first place of the file's origin that the list shows — its own
  // chip, the chip of the file it was cut out of, or the bubble of its message.
  // A child's own chip sits under the split step row, which arrives with the
  // admin trace a moment after this panel mounts: while those rows are due and
  // not loaded yet, the request waits, so an admin does not land on the parent.
  const traceRowsDue = traceOn && showSteps && trace === null && traceError === null;
  useEffect(() => {
    if (!focusedFileId) return;
    const file = files.find((f) => f.id === focusedFileId);
    if (file?.parent_file_id && traceRowsDue) return;
    // A part's chip sits under the split step row inside its original's block
    // (openspec `conversation-file-blocks`): open the closed blocks around it
    // first. The request stays, so this effect runs again once they are open.
    const hidden = file ? enclosingFileIds(file, filesById).filter((id) => closedBlocks.has(id)) : [];
    if (hidden.length > 0) {
      setClosedBlocks((prev) => {
        const next = new Set(prev);
        for (const id of hidden) next.delete(id);
        return next;
      });
      return;
    }
    const target = file ? fileOriginTargets(file, files).find((candidate) => showInView(fileOriginSelector(candidate))) : undefined;
    if (target?.kind === 'chip') {
      const fileId = target.fileId;
      setHighlightedFileId(fileId);
      window.setTimeout(() => setHighlightedFileId((id) => (id === fileId ? null : id)), 2000);
    } else if (target?.kind === 'message') {
      const messageId = target.messageId;
      setHighlightedId(messageId);
      window.setTimeout(() => setHighlightedId((id) => (id === messageId ? null : id)), 2000);
    }
    // As for a message request: the caller clears it, the timers outlive the re-run.
    onFocusedMessageShown?.();
  }, [focusedFileId, files, filesById, closedBlocks, traceRowsDue, onFocusedMessageShown, showInView]);

  const attachmentLabel = (file: ClientFile): string => {
    // A child cut out of a multi-document PDF: the original's name plus its pages,
    // after the name of the list document it matched (its label) when it has one.
    const parent = file.parent_file_id ? files.find((f) => f.id === file.parent_file_id) : undefined;
    if (parent && file.page_from != null && file.page_to != null) {
      const source = `${attachmentLabel(parent)} · ${childPagesShort(t, file)}`;
      return file.label ? `${file.label} · ${source}` : source;
    }
    if (file.label) return file.label;
    if (!hasSyntheticName(file)) return file.filename;
    if (file.content_type.startsWith('image/')) return t.attachmentImage;
    if (file.content_type === 'application/pdf') return t.attachmentPdf;
    return t.attachmentFile;
  };

  // Jump buttons (openspec `conversation-timeline`): each shows only while its
  // end is out of view, and only while the reader is scrolling (plus a short
  // grace period) so a still chat carries no overlay. Both ends are sampled on
  // every scroll event and on every resize, because content growth can make a
  // short chat scrollable without any scroll event.
  const [atTop, setAtTop] = useState(true);
  const [atBottom, setAtBottom] = useState(true);
  const [scrolling, setScrolling] = useState(false);
  const scrollIdleTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(scrollIdleTimer.current), []);

  const sampleEnds = () => {
    const el = bodyRef.current;
    if (!el) return;
    setAtTop(el.scrollTop <= 4);
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
  };

  const trackScroll = () => {
    const el = bodyRef.current;
    if (!el) return;
    const wasFollowing = nearBottomRef.current;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    sampleEnds();
    // The follow pin (new content while already at the bottom) scrolls on its
    // own; that is not the reader scrolling, so it must not show the buttons.
    if (wasFollowing && nearBottomRef.current) return;
    setScrolling(true);
    clearTimeout(scrollIdleTimer.current);
    scrollIdleTimer.current = setTimeout(() => setScrolling(false), 3000);
  };

  const jumpTo = (end: 'top' | 'bottom') => {
    const el = bodyRef.current;
    if (!el) return;
    // Re-arm following before the smooth scroll: its last scroll event lands
    // within the follow margin, so `trackScroll` keeps the pin on afterwards.
    if (end === 'bottom') nearBottomRef.current = true;
    el.scrollTo({ top: end === 'bottom' ? el.scrollHeight : 0, behavior: 'smooth' });
  };

  // Open at the latest message and stay there while the content grows — messages
  // arriving, trace rows loading, images decoding, the panel getting its final
  // height — unless the user has scrolled up to read older messages. A
  // ResizeObserver on the list (and on the panel, for viewport changes) sees
  // every one of those; an effect keyed on the data cannot, because the DOM often
  // has not reached its final size when React commits.
  useEffect(() => {
    const el = bodyRef.current;
    const list = listRef.current;
    if (!el || !list) return;
    const follow = () => {
      const held = focusHoldRef.current ? list.querySelector<HTMLElement>(focusHoldRef.current) : null;
      if (held) held.scrollIntoView({ block: 'center' });
      else if (nearBottomRef.current) el.scrollTop = el.scrollHeight;
      setAtTop(el.scrollTop <= 4);
      setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
    };
    follow();
    const ro = new ResizeObserver(follow);
    ro.observe(list);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const retryDraft = async () => {
    setRetryBusy(true);
    setRetryError(null);
    try {
      await onRetryDraft();
    } catch (err) {
      setRetryError(err instanceof ApiError ? err.message : t.retryDraftFailed);
    } finally {
      setRetryBusy(false);
    }
  };

  const retrySend = async () => {
    setSendRetryBusy(true);
    setSendRetryError(null);
    try {
      await onRetrySend();
    } catch (err) {
      setSendRetryError(err instanceof ApiError ? err.message : t.retrySendFailed);
    } finally {
      setSendRetryBusy(false);
    }
  };

  // Regenerating a scheduled draft goes through the same redraft endpoint as the
  // failed-draft Retry: it discards the current draft and has the agent re-plan.
  const regenerateDraft = async () => {
    setRegenBusy(true);
    setRegenError(null);
    try {
      await onRetryDraft();
    } catch (err) {
      setRegenError(err instanceof ApiError ? err.message : t.regenerateFailed);
    } finally {
      setRegenBusy(false);
    }
  };

  // The paused line's Resume: a preserved message is shown in the modal before
  // anything can go out; the modal decides the timing wording from the clock.
  const requestResume = () => {
    if (nextScheduled) {
      setPreviewingResume(true);
      return;
    }
    // Nothing preserved: nothing to show, the agent plans again.
    void togglePause(false);
  };
  // The modal lives only while there is a preserved message of a paused client
  // to show. Without this, a draft that disappeared and came back would reopen it.
  useEffect(() => {
    if (!paused || !nextScheduled) setPreviewingResume(false);
  }, [paused, nextScheduled]);

  const togglePause = async (next: boolean) => {
    setPauseBusy(true);
    setPauseError(null);
    try {
      await onTogglePause(next);
    } catch (err) {
      setPauseError(err instanceof ApiError ? err.message : t.pauseFailed);
    } finally {
      setPauseBusy(false);
    }
  };

  const copyConversation = async () => {
    // agent_reasoning is the LLM's internal explanation for the follow-up decision
    // (mainly the chosen send time); absent on client messages and pre-feature emails.
    const copyRows: { time: string; sender: string; channel: string; status: string; subject: string; body: string; agent_reasoning?: string; attachments?: string[] }[] =
      messages.map((message) => {
        const attachments = filesByMessage.get(message.id);
        return {
          time: message.sent_at ?? message.created_at,
          sender: message.direction === 'outbound' ? 'agent' : 'client',
          channel: message.channel,
          status: message.status,
          subject: message.subject,
          body: message.body,
          ...(message.reasoning ? { agent_reasoning: message.reasoning } : {}),
          ...(attachments ? { attachments: attachments.map((f) => f.filename) } : {}),
        };
      });
    if (nextScheduled) {
      copyRows.push({
        time: nextScheduled.scheduledFor,
        sender: 'agent',
        channel: nextScheduled.channel,
        status: paused ? 'paused' : 'pending',
        subject: nextScheduled.subject ?? '',
        body: nextScheduled.body ?? '',
        ...(nextScheduled.reasoning ? { agent_reasoning: nextScheduled.reasoning } : {}),
      });
    }
    await navigator.clipboard.writeText(JSON.stringify(copyRows, null, 2));
    setCopied(true);
    clearTimeout(copyResetTimer.current);
    copyResetTimer.current = setTimeout(() => setCopied(false), 1600);
  };

  // The rows of the list: the thread with the trace rows the toggles ask for,
  // and — with the grouped toggle on — the adapter steps held under their
  // call's row, the rows of each received file gathered in that file's block
  // (openspec `conversation-file-blocks`), and the rows of each client message
  // and of each planner run gathered in theirs (openspec
  // `conversation-step-blocks`). The toggle is offered only while the LLM calls
  // or the code steps are shown; with the planner calls alone the list is flat.
  const mergedRows = mergeTrace(visibleMessages, traceOn ? visibleTrace : null, { calls: showCalls, steps: showSteps, plannerCalls: showPlannerCalls });
  const grouped = traceOn && showByFile && (showCalls || showSteps) && trace !== null;
  const heldRows = grouped ? holdAdapterSteps(mergedRows) : null;
  const heldSteps: HeldSteps = heldRows?.held ?? NO_HELD;
  const timelineRows: BlockedRow[] =
    heldRows && traceLinks ? groupByMessageAndRun(groupByFile(heldRows.rows, filesById, traceLinks.calls, heldSteps), traceLinks, heldSteps) : mergedRows;
  const traceFiles: StepFilesProps = { byId: filesById, childrenByParent, attachmentLabel, onOpenFile: setViewingFile, highlightedFileId };
  const traceDraft: DraftRowProps = { showChannelBadge: showChannelBadges, channelLabel };
  const blockProps: BlockRowProps = { files: traceFiles, draft: traceDraft, showCost: showCosts, held: heldSteps, closed: closedBlocks, onToggle: toggleBlock };

  return (
    <section className="card panel">
      <div className="panel-header">
        {showChannelFilter && (
          <div
            className="seg-control"
            role="group"
            aria-label={t.conversationTimeline}
            style={{ '--seg-i': channelFilters.indexOf(filter), '--seg-n': channelFilters.length } as CSSProperties}
          >
            <span className="seg-thumb" aria-hidden="true" />
            {channelFilters.map((option) => (
              <button
                key={option}
                type="button"
                className={`seg-option ${filter === option ? 'seg-active' : ''}`}
                aria-pressed={filter === option}
                onClick={() => setFilter(option)}
              >
                {option !== 'all' && (
                  <span className={`seg-icon seg-icon-${option}`}>
                    {option === 'email' ? icon.mail : icon.whatsapp}
                  </span>
                )}
                {option === 'all' ? t.filterAll : channelLabel(option)}
              </button>
            ))}
          </div>
        )}
        <div className="panel-header-actions">
          {traceAvailable && (
            <>
              {canCalls && (
                <Gate permission="see.llm_calls">
                <label className="muted timeline-trace-toggle" title={t.conversationTraceTitle}>
                  <input id="conversation-trace-calls" type="checkbox" checked={showCalls} onChange={(e) => toggleTrace('calls', e.target.checked)} />
                  {t.conversationTraceCalls}
                </label>
                </Gate>
              )}
              {/* Always offered: with the LLM calls toggle off it shows the planner's calls alone. */}
              {canCalls && (
                <Gate permission="see.llm_calls">
                <label className="muted timeline-trace-toggle" title={t.conversationTracePlannerCallsTitle}>
                  <input id="conversation-trace-planner-calls" type="checkbox" checked={showPlannerCalls} onChange={(e) => toggleTrace('plannerCalls', e.target.checked)} />
                  {t.conversationTracePlannerCalls}
                </label>
                </Gate>
              )}
              {canSteps && (
                <Gate permission="see.code_steps">
                <label className="muted timeline-trace-toggle" title={t.conversationTraceTitle}>
                  <input id="conversation-trace-steps" type="checkbox" checked={showSteps} onChange={(e) => toggleTrace('steps', e.target.checked)} />
                  {t.conversationTraceSteps}
                </label>
                </Gate>
              )}
              {/* Only the rows of the LLM calls and code steps toggles belong to a file; the stored choice survives while hidden. */}
              {(showCalls || showSteps) && (
                <label className="muted timeline-trace-toggle" title={t.conversationTraceByFileTitle}>
                  <input id="conversation-trace-by-file" type="checkbox" checked={showByFile} onChange={(e) => toggleTrace('byFile', e.target.checked)} />
                  {t.conversationTraceByFile}
                </label>
              )}
              {/* Only meaningful while call rows are shown; the stored choice survives while hidden. */}
              {showAnyCalls && (
                <label className="muted timeline-trace-toggle" title={t.conversationTraceCostsTitle}>
                  <input id="conversation-trace-costs" type="checkbox" checked={showCosts} onChange={(e) => toggleTrace('costs', e.target.checked)} />
                  {t.conversationTraceCosts}
                </label>
              )}
            </>
          )}
          {visibleMessages.length > 0 && (
            <span className="muted panel-count">
              {visibleMessages.length === 1 ? t.oneMessage : t.nMessages(visibleMessages.length)}
            </span>
          )}
          {/* Pause while nothing is scheduled (openspec `conversation-pause`): the
              scheduled bubble carries its own control; this one covers the wait
              for a reply, the quiet window and the drafting states, without
              adding a row to a timeline that must end at the last message. */}
          {showHeaderPause({ readOnly: !canPause, goalStatus, paused, hasScheduled: nextScheduled != null }) && (
            <Gate permission="ws.conversation.pause">
            <button
              type="button"
              className="btn btn-ghost btn-small header-pause-btn"
              onClick={() => togglePause(true)}
              disabled={pauseBusy}
              title={t.pauseConversationTitle}
            >
              <span className="paused-icon">{icon.pause}</span>
              {pauseBusy ? t.pausing : t.pauseSchedule}
            </button>
            </Gate>
          )}
          {(messages.length > 0 || nextScheduled) && (
            <button
              className={`icon-btn ${copied ? 'icon-btn-success' : ''}`}
              onClick={copyConversation}
              title={copied ? t.copied : t.copyConversation}
              aria-label={copied ? t.copied : t.copyConversation}
            >
              {copied ? icon.check : icon.copy}
            </button>
          )}
        </div>
      </div>
      <div className="panel-body" ref={bodyRef} onScroll={trackScroll}>
        {pauseError && <div className="error-banner">{pauseError}</div>}
        {retryError && <div className="error-banner">{retryError}</div>}
        {regenError && <div className="error-banner">{regenError}</div>}
        {sendRetryError && <div className="error-banner">{sendRetryError}</div>}
        {approveError && <div className="error-banner">{approveError}</div>}
        {sentNowId && !approveError && (
          <div className="ok-banner sent-now-banner" role="status">
            <span>{t.approveDraftSentNow}</span>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setSentNowId(null)}>
              {t.dismiss}
            </button>
          </div>
        )}
        {visibleMessages.length === 0 && !showScheduled && goalStatus !== 'pending' && (
          <p className="muted">{t.noMessagesExchangedYet}</p>
        )}
        {traceError && traceOn && <div className="error-banner">{traceError}</div>}
        <ol className="timeline" ref={listRef}>
          {timelineRows.map((row) => {
            if (row.kind === 'fileBlock') return <FileBlockRow key={`block-${row.file.id}`} block={row} {...blockProps} />;
            if (row.kind === 'messageBlock') return <MessageBlockRow key={`message-block-${row.messageId}`} block={row} {...blockProps} />;
            if (row.kind === 'runBlock') return <RunBlockRow key={`run-block-${row.runId}`} block={row} {...blockProps} />;
            if (row.kind !== 'message') {
              return <TraceRow key={traceRowKey(row)} entry={row} files={traceFiles} draft={traceDraft} showCost={showCosts} held={heldSteps} />;
            }
            const { message, index: i } = row;
            const outbound = message.direction === 'outbound';
            const prev = i > 0 ? visibleMessages[i - 1] : undefined;
            // WhatsApp messages have no subject; only email bubbles show a thread title.
            const newSubject =
              message.channel === 'email' &&
              message.subject !== '' &&
              (!prev || subjectKey(message.subject) !== subjectKey(prev.subject));
            const attachments = filesByMessage.get(message.id) ?? [];
            return (
              <li
                key={message.id}
                id={`message-${message.id}`}
                className={`timeline-item ${outbound ? 'outbound' : 'inbound'}${highlightedId === message.id ? ' highlighted' : ''}`}
              >
                <div className="timeline-meta">
                  {showChannelBadges && (
                    <span className={`channel-badge channel-${message.channel}`}>{channelLabel(message.channel)}</span>
                  )}
                  <span className="muted">{formatTimestamp(message.sent_at ?? message.created_at)}</span>
                </div>
                <div className="bubble">
                  {newSubject && <div className="bubble-subject" dir="auto">{message.subject}</div>}
                  {/* WhatsApp media can arrive with no text at all — a chip-only bubble. */}
                  {(message.body !== '' || attachments.length === 0) && (
                    <div className="bubble-body" dir="auto">{message.body}</div>
                  )}
                  {/* The answers a question of the questionnaire offered (openspec `questionnaire-conversation`): what the client saw, not controls. A text without controls lists them itself. */}
                  {outbound && message.wa_content_sid && message.offered_options && message.offered_options.length > 0 && (
                    <ul className="bubble-offered">
                      {message.offered_options.map((option) => (
                        <li key={option.id} className="answer-chip">{option.label}</li>
                      ))}
                    </ul>
                  )}
                  {message.blocked && (
                    <div className="bubble-blocked">
                      <span className="badge badge-danger" title={t.messageBlockedTitle}>{t.messageBlocked}</span>
                    </div>
                  )}
                  {attachments.length > 0 && (
                    <div className="bubble-attachments">
                      {attachments.map((file) => (
                        <AttachmentChip
                          key={file.id}
                          file={file}
                          label={attachmentLabel(file)}
                          onOpen={setViewingFile}
                          highlighted={highlightedFileId === file.id}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
          {showScheduled && nextScheduled && (
            <li className="timeline-divider" aria-hidden="true">
              <span className="timeline-divider-label">
                <span className="scheduled-dot" />
                {t.scheduledDivider}
              </span>
            </li>
          )}
          {showScheduled && nextScheduled && (
            <li className={`timeline-item outbound scheduled ${sendFailed ? 'send-failed' : ''}`}>
              <div className="timeline-meta">
                {showChannelBadges && (
                  <span className={`channel-badge channel-${nextScheduled.channel}`}>
                    {channelLabel(nextScheduled.channel)}
                  </span>
                )}
                <span className={`scheduled-note ${sendFailed ? 'scheduled-note-failed' : ''}`}>
                  {sendFailed ? (
                    <>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
                        <path d="M12 9v4M12 17h.01" />
                      </svg>
                      {t.sendFailedNote}
                    </>
                  ) : (
                    <>
                      <svg
                        className="scheduled-clock"
                        viewBox="0 0 16 16"
                        width="12"
                        height="12"
                        aria-hidden="true"
                      >
                        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                        <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                      {nextScheduled.heldAt
                        ? t.reviewHeldNote(formatTimestamp(nextScheduled.scheduledFor))
                        : formatTimestamp(nextScheduled.scheduledFor)}
                    </>
                  )}
                </span>
                {nextScheduled.reviewPending && (
                  <span className="badge badge-pending review-pending-badge">{t.reviewWaitBadge}</span>
                )}
                {canApprove && pendingReview && (
                  <Gate permission="review.approve">
                  <button
                    type="button"
                    className="btn btn-primary btn-small approve-draft-btn"
                    onClick={openApproveModal}
                    disabled={approveBusy || regenBusy || pauseBusy}
                  >
                    {approveBusy ? t.approvingDraft : t.reviewApprove}
                  </button>
                  </Gate>
                )}
                {readOnly ? null : sendFailed ? (
                  <>
                    {canSend && (
                      <Gate permission="ws.conversation.send">
                      <button
                        type="button"
                        className="btn btn-ghost btn-small retry-send-btn"
                        onClick={retrySend}
                        disabled={sendRetryBusy || regenBusy}
                      >
                        {sendRetryBusy ? t.retryingSend : t.retrySend}
                      </button>
                      </Gate>
                    )}
                    {canRedraft && (
                      <Gate permission="ws.conversation.redraft">
                      <button
                        type="button"
                        className="btn btn-ghost btn-small regenerate-btn"
                        onClick={regenerateDraft}
                        disabled={regenBusy || sendRetryBusy}
                      >
                        {regenBusy ? t.regeneratingDraft : t.regenerateDraft}
                      </button>
                      </Gate>
                    )}
                  </>
                ) : (
                  <>
                    {/* A draft awaiting admin approval cannot be sent by the accountant
                        (openspec `review-wait-visibility`): the badge says so, no control. */}
                    {canSend && !nextScheduled.reviewPending && (
                      <Gate permission="ws.conversation.send">
                      <button
                        type="button"
                        className="btn btn-ghost btn-small send-now-btn"
                        onClick={() => setConfirmingSendNow(true)}
                        disabled={regenBusy}
                      >
                        {t.sendNow}
                      </button>
                      </Gate>
                    )}
                    {/* The weekly reminder is a fixed text (openspec `weekly-reminder`): nothing to redraft. */}
                    {canRedraft && !nextScheduled.fixedReminder && (
                      <Gate permission="ws.conversation.redraft">
                      <button
                        type="button"
                        className="btn btn-ghost btn-small regenerate-btn"
                        onClick={regenerateDraft}
                        disabled={regenBusy || pauseBusy}
                      >
                        {regenBusy ? t.regeneratingDraft : t.regenerateDraft}
                      </button>
                      </Gate>
                    )}
                    {/* A held message is already stopped (openspec `review-wait-visibility`):
                        pausing it would only block the admin's approval, so no pause control. */}
                    {canPause && nextScheduled.heldAt == null && (
                      <Gate permission="ws.conversation.pause">
                      <button
                        type="button"
                        className="btn btn-ghost btn-small pause-btn"
                        onClick={() => togglePause(true)}
                        disabled={pauseBusy || regenBusy}
                      >
                        {t.pauseSchedule}
                      </button>
                      </Gate>
                    )}
                  </>
                )}
              </div>
              <div className="bubble bubble-scheduled">
                {nextScheduled.body ? (
                  <>
                    {nextScheduled.channel === 'email' &&
                      nextScheduled.subject &&
                      subjectKey(nextScheduled.subject) !== subjectKey(messages[messages.length - 1]?.subject ?? '') && (
                        <div className="bubble-subject" dir="auto">{nextScheduled.subject}</div>
                      )}
                    <div className="bubble-body" dir="auto">{nextScheduled.body}</div>
                  </>
                ) : (
                  <div className="muted">{t.scheduledDraftUnavailable}</div>
                )}
              </div>
            </li>
          )}
          {/* Paused (openspec `conversation-pause`): one line, with or without a
              preserved message. Nothing of that message is shown here — a text and
              a time on screen read as "this will be sent". Resume shows them in a
              modal first; with nothing preserved it has the agent plan again. */}
          {pausedKind && (
            <li className="timeline-item outbound scheduled">
              <div className="bubble bubble-scheduled bubble-paused">
                <span className="paused-icon">{icon.pause}</span>
                <span>
                  {pausedKind === 'declined' ? t.declinedNotice : pausedKind === 'overdue' ? t.overdueNotice : t.pausedLine}
                </span>
                {canPause && (
                  <Gate permission="ws.conversation.pause">
                  <button
                    type="button"
                    className="btn btn-ghost btn-small resume-btn"
                    onClick={requestResume}
                    disabled={pauseBusy}
                  >
                    {pauseBusy ? t.resuming : t.resumeSchedule}
                  </button>
                  </Gate>
                )}
              </div>
            </li>
          )}
          {/* Held by a provider outage (openspec `llm-provider-outage`): the agent waits for
              the system and continues by itself — a calm notice, no retry, no cause. */}
          {!readOnly && activity === 'held' && (
            <li className="timeline-item outbound scheduled drafting">
              <div className="bubble bubble-scheduled bubble-drafting">
                <svg className="scheduled-clock" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <span>{t.draftingHeld}</span>
              </div>
            </li>
          )}
          {/* The agent chose to wait (openspec `wait-for-team-answer`): a calm notice with its
              reason, never the stuck notice. "Write now" is the manual redraft; with an open
              team question the notice names its addressee and opens the questions tab. */}
          {!readOnly && activity === 'chosen_wait' && (
            <li className="timeline-item outbound scheduled">
              <div className="bubble bubble-scheduled bubble-agent-waiting">
                <svg className="scheduled-clock" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <span className="agent-waiting-text">
                  <span>{t.agentWaiting}</span>
                  {waitingReason && <span className="agent-waiting-reason">{t.agentWaitingReason(waitingReason)}</span>}
                  {waitingFor && <span className="agent-waiting-reason">{t.agentWaitingFor(waitingFor)}</span>}
                </span>
                <span className="agent-waiting-actions">
                  {waitingFor && onOpenQuestions && (
                    <button type="button" className="btn btn-ghost btn-small" onClick={onOpenQuestions}>
                      {t.agentWaitingOpenQuestions}
                    </button>
                  )}
                  {canRedraft && (
                    <Gate permission="ws.conversation.redraft">
                    <button type="button" className="btn btn-ghost btn-small" onClick={retryDraft} disabled={retryBusy}>
                      {retryBusy ? t.agentWaitingWriting : t.agentWaitingWriteNow}
                    </button>
                    </Gate>
                  )}
                </span>
              </div>
            </li>
          )}
          {/* Drafting failed (the attempt threw) or stalled (killed mid-flight and will
              never finish): swap the pulsing placeholder for a notice with a manual retry. */}
          {!readOnly && (activity === 'failed' || activity === 'stuck') && (
            <li className="timeline-item outbound scheduled">
              <div className="bubble bubble-scheduled bubble-draft-failed">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
                  <path d="M12 9v4M12 17h.01" />
                </svg>
                <span>{activity === 'failed' ? (failedReason ?? t.draftingFailed) : t.draftingStuck}</span>
                {canRedraft && (
                  <Gate permission="ws.conversation.redraft">
                  <button
                    type="button"
                    className="btn btn-ghost btn-small retry-draft-btn"
                    onClick={retryDraft}
                    disabled={retryBusy}
                  >
                    {retryBusy ? t.retryingDraft : t.retryDraft}
                  </button>
                  </Gate>
                )}
              </div>
            </li>
          )}
          {/* The agent is analyzing the turn's inputs (files, verification) or writing the
              message. A queued run, or nothing at all, shows no placeholder. */}
          {!readOnly && (activity === 'processing' || activity === 'drafting') && (
            <li className="timeline-item outbound scheduled drafting">
              <div className="bubble bubble-scheduled bubble-drafting">
                <svg
                  className="scheduled-clock drafting-clock"
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  aria-hidden="true"
                >
                  <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <span>{activity === 'processing' ? t.processingInputs(processingInputsOf(messages, (id) => filesByMessage.has(id))) : t.draftingMessage(messages.length === 0)}</span>
              </div>
            </li>
          )}
        </ol>
        {!nextScheduled && goalStatus === 'complete' && !hideStatusFooter && (
          <p className="muted timeline-footer">{t.goalCompleteFooter}</p>
        )}
      </div>
      {/* Hidden (idle) buttons stay mounted so they fade instead of popping and
          stay reachable by keyboard; CSS turns pointer events off while hidden. */}
      {!atTop && (
        <button
          type="button"
          className="timeline-jump timeline-jump-top"
          data-visible={scrolling}
          aria-label={t.timelineJumpToFirst}
          title={t.timelineJumpToFirst}
          onClick={() => jumpTo('top')}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17l5-5 5 5" />
            <path d="M7 11l5-5 5 5" />
          </svg>
        </button>
      )}
      {!atBottom && (
        <button
          type="button"
          className="timeline-jump timeline-jump-bottom"
          data-visible={scrolling}
          aria-label={t.timelineJumpToLatest}
          title={t.timelineJumpToLatest}
          onClick={() => jumpTo('bottom')}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 7l5 5 5-5" />
            <path d="M7 13l5 5 5-5" />
          </svg>
        </button>
      )}
      {confirmingApprove === 'now' && pendingReview && (
        <ConfirmModal
          warning
          title={t.approveDraftNowTitle}
          note={t.approveDraftNowNote}
          confirmLabel={t.approveDraftNowConfirm}
          onConfirm={() => void approveDraft()}
          onClose={() => setConfirmingApprove(null)}
        />
      )}
      {confirmingApprove === 'scheduled' && pendingReview && nextScheduled && (
        <ConfirmModal
          title={t.reviewApprove}
          note={t.approveDraftConfirm(formatTimestamp(nextScheduled.scheduledFor))}
          confirmLabel={t.reviewApprove}
          onConfirm={() => void approveDraft()}
          onClose={() => setConfirmingApprove(null)}
        />
      )}
      {previewingResume && paused && nextScheduled && (
        <ResumePreviewModal
          message={nextScheduled}
          onConfirm={() => void togglePause(false)}
          onClose={() => setPreviewingResume(false)}
        />
      )}
      {confirmingSendNow && nextScheduled && (
        <SendNowModal
          channel={nextScheduled.channel}
          waitingForAdmin={nextScheduled.reviewPending}
          onSendNow={onSendNow}
          onClose={() => setConfirmingSendNow(false)}
        />
      )}
      {viewingFile && (
        <FileViewModal clientId={viewingFile.client_id} file={viewingFile} onClose={() => setViewingFile(null)} />
      )}
    </section>
  );
}
