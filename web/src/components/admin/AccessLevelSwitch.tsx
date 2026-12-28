import type { CSSProperties } from 'react';

export interface AccessLevelOption<K extends string> {
  key: K;
  label: string;
  /** This choice is not offered now (the others still are). */
  blocked?: boolean;
  /** Why it is blocked, as the tooltip. */
  blockedTitle?: string;
}

/**
 * Several kinds of admin access as one switch: the chosen one is the pressed
 * button. `value` null = none of them describes the person (his permissions
 * were chosen one by one), so no button is pressed.
 */
export function AccessLevelSwitch<K extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly AccessLevelOption<K>[];
  value: K | null;
  disabled: boolean;
  onChange: (key: K) => void;
}) {
  const index = options.findIndex((option) => option.key === value);
  return (
    <div className="seg-control permission-level" role="group" aria-label={label} style={{ '--seg-i': Math.max(0, index), '--seg-n': options.length } as CSSProperties}>
      {index >= 0 && <span className="seg-thumb" aria-hidden="true" />}
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className={`seg-option ${value === option.key ? 'seg-active' : ''}`}
          aria-pressed={value === option.key}
          disabled={disabled || value === option.key || option.blocked === true}
          title={option.blocked ? option.blockedTitle : undefined}
          onClick={() => onChange(option.key)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
