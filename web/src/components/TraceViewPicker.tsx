import { Gate } from '../agents/Gate';
import { useT } from '../i18n';
import { useSample } from '../sample/sampleContext';
import { Dropdown } from './Dropdown';
import type { TraceView } from './traceView';

/** The options in the order of the picker, each with the permission that offers it; "none" needs no permission. */
const VIEW_OPTIONS: readonly { view: TraceView; permission: string | null }[] = [
  { view: 'none', permission: null },
  { view: 'planner', permission: 'see.llm_calls' },
  { view: 'calls', permission: 'see.llm_calls' },
  { view: 'steps', permission: 'see.code_steps' },
];

/**
 * The view picker of the admin trace (openspec `conversation-trace`, "A view
 * picker chooses the trace rows of the conversation"): one dropdown with the
 * options the viewer may use, each adding rows to the one before it. Admin
 * only: the timeline renders it under the same condition as the trace itself.
 *
 * In the sample of the app the options are drawn side by side (openspec
 * `permission-sample-app`): each is the part of the permission that offers it,
 * and a closed list would leave those two permissions with no part to press.
 * A press there picks the permission and changes no row.
 */
export function TraceViewPicker({ value, offered, onChange }: { value: TraceView; offered: readonly TraceView[]; onChange: (view: TraceView) => void }) {
  const { t } = useT();
  const sample = useSample();
  const labels: Record<TraceView, string> = {
    none: t.conversationTraceViewNone,
    planner: t.conversationTracePlannerCalls,
    calls: t.conversationTraceViewCalls,
    steps: t.conversationTraceSteps,
  };

  if (sample) {
    return (
      <span id="conversation-trace-view" className="timeline-trace-view-open" role="group" aria-label={t.conversationTraceViewLabel}>
        {VIEW_OPTIONS.map(({ view, permission }) => {
          const option = (
            <button key={view} type="button" className={`timeline-trace-view-option${view === value ? ' selected' : ''}`}>
              {labels[view]}
            </button>
          );
          return permission ? (
            <Gate key={view} permission={permission}>
              {option}
            </Gate>
          ) : (
            option
          );
        })}
      </span>
    );
  }

  return (
    <span id="conversation-trace-view" className="timeline-trace-view" aria-label={t.conversationTraceViewLabel}>
      <Dropdown
        value={value}
        options={offered.map((view) => ({ value: view, label: labels[view] }))}
        onChange={(next) => onChange(next as TraceView)}
        title={t.conversationTraceViewTitle}
        listMinWidth={170}
      />
    </span>
  );
}
