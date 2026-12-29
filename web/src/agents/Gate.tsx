import { useEffect, useRef, type KeyboardEvent, type ReactNode, type SyntheticEvent } from 'react';
import { useT } from '../i18n';
import { useSample, type SampleState } from '../sample/sampleContext';
import { useViewer } from './ApiContext';
import { gateShows, sampleMark, samplePicks } from './gateRules';

interface Props {
  /** The permission that shows the element. */
  permission?: string;
  /** Several permissions, any of which shows the element. In the sample such an element is drawn as it is and is no control. */
  anyOf?: readonly string[];
  /**
   * `part` (the default): a button, a list, a card. In the sample a press on it
   * picks the permission for the bar above the sample and does not run the
   * element's own action.
   * `place`: a tab. In the sample a press opens it, and only its mark is drawn.
   */
  kind?: 'part' | 'place';
  /**
   * The element is shown also to a viewer without the permission, switched off
   * or read only. The gate then changes nothing in the normal app; in the
   * sample it marks the element as the control of the permission.
   */
  shownAlways?: boolean;
  children: ReactNode;
}

/**
 * An element that a permission shows or hides (openspec `visual-permissions`,
 * design decision 5). In the normal app it renders its children when the
 * viewer holds the permission, the same as `can(key) && ...`. In the sample of
 * the app on the page of a person it always renders them, marks them as held
 * or not held by the person of that page, and for a part turns a press into a
 * pick: the bar of the page then speaks of the permission, and only its one
 * button gives or takes it.
 */
export function Gate({ permission, anyOf, kind = 'part', shownAlways = false, children }: Props) {
  const { can } = useViewer();
  const sample = useSample();
  if (!sample) return shownAlways || gateShows(can, permission, anyOf) ? <>{children}</> : null;
  return (
    <SampleGate permission={permission} kind={kind} sample={sample}>
      {children}
    </SampleGate>
  );
}

/** Elements a keyboard reaches without help. */
const NATIVE_FOCUS = 'a[href], button, input, select, textarea, [tabindex]';

function SampleGate({ permission, kind, sample, children }: { permission?: string; kind: 'part' | 'place'; sample: SampleState; children: ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLSpanElement>(null);
  const mark = sampleMark(sample.held, sample.fullAdmin, permission);
  const picks = samplePicks(kind, permission);
  const picked = permission !== undefined && sample.picked === permission;
  const label = permission ? `${sample.names[permission] ?? permission}: ${mark === 'held' ? t.sampleHeld : t.sampleNotHeld}` : '';

  // The wrapper has no box of its own (display: contents), so the marks, the
  // tooltip and the keyboard stop sit on its element children. They are set
  // after every render: the children change with the screen.
  useEffect(() => {
    const span = ref.current;
    if (!span || !permission) return;
    for (const el of Array.from(span.children)) {
      if (!(el instanceof HTMLElement) || el.classList.contains('perm-gate')) continue;
      el.title = label;
      if (kind !== 'part') continue;
      el.setAttribute('aria-pressed', picked ? 'true' : 'false');
      if (!el.matches(NATIVE_FOCUS)) {
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.dataset.permKey = '1';
      }
    }
  });

  // A gate inside this one (a button of a card that is itself a part, a tab inside a panel) answers for what is in it.
  const own = (event: SyntheticEvent) => event.target instanceof Element && event.target.closest('.perm-gate[data-permission]') === ref.current;

  // A press on a part never reaches the element's own handler: nothing is added, sent or deleted in the sample.
  const press = (event: SyntheticEvent) => {
    if (!own(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (picks && permission) sample.pick(permission);
  };
  // A press on a tab opens it as in the app, and the bar speaks of the open tab again.
  const openPlace = (event: SyntheticEvent) => {
    if (own(event)) sample.pick(null);
  };
  const keyPress = (event: KeyboardEvent) => {
    // Enter or space on an element this gate made focusable. A real button turns the key into a click itself.
    if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLElement && event.target.dataset.permKey === '1') press(event);
  };
  const point = (event: SyntheticEvent) => {
    if (permission && own(event)) sample.hover(permission);
  };
  // Only focus that came from the keyboard counts: a press with the mouse also moves the focus, and it stays after the pointer left.
  const focus = (event: SyntheticEvent) => {
    if (permission && own(event) && event.target instanceof HTMLElement && event.target.matches(':focus-visible')) sample.focus(permission);
  };
  // A gate of several permissions is drawn as it is: it catches nothing.
  const part = kind === 'part' && permission !== undefined;

  return (
    <span
      ref={ref}
      className={`perm-gate perm-${kind} perm-${mark}${picked ? ' perm-picked' : ''}`}
      style={{ display: 'contents' }}
      data-permission={permission}
      // A list of choices opens when the mouse goes down, before the press: stop it there too.
      onMouseDownCapture={part ? (event) => own(event) && event.preventDefault() : undefined}
      onClickCapture={part ? press : kind === 'place' ? openPlace : undefined}
      onSubmitCapture={part ? press : undefined}
      onKeyDownCapture={part ? keyPress : undefined}
      onMouseOver={permission ? point : undefined}
      onMouseLeave={permission ? () => sample.hover(null) : undefined}
      onFocusCapture={permission ? focus : undefined}
      onBlurCapture={permission ? () => sample.focus(null) : undefined}
    >
      {children}
    </span>
  );
}
