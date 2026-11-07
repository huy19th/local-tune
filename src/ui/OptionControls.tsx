import { useId, type KeyboardEvent, type ReactNode } from 'react'

/**
 * Controls for the options on the Settings page: a choice of a few values (radio buttons shown as a segmented
 * control) and an on/off switch. Both show the chosen value, take effect on change, and work with the keyboard
 * alone: Tab to the control, arrow keys to pick a choice, Space or Enter to flip a switch.
 *
 * @requirement REQ-UI-004
 * @see docs/srs/07-ui.md
 */

/** Keys these controls use themselves, kept from the player's page-wide shortcuts (REQ-PLAY-010, REQ-PLAY-011). */
const OWN_KEYS = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

function keepOwnKeys(e: KeyboardEvent) {
  if (OWN_KEYS.has(e.key)) e.stopPropagation()
}

export interface Choice<T extends string> {
  value: T
  label: string
  /** Optional picture above the label, e.g. a small preview of the choice. */
  preview?: ReactNode
}

export interface ChoiceGroupProps<T extends string> {
  label: string
  /** A short help text under the label, e.g. why the option is disabled. */
  description?: ReactNode
  choices: readonly Choice<T>[]
  value: T
  onChange(value: T): void
  disabled?: boolean
}

/** One value out of a few, e.g. Theme: System / Light / Dark. Exposed as a radio group named by `label`. */
export function ChoiceGroup<T extends string>({ label, description, choices, value, onChange, disabled }: ChoiceGroupProps<T>) {
  const id = useId()
  return (
    <fieldset
      className="option"
      role="radiogroup"
      disabled={disabled}
      aria-describedby={description ? `${id}-description` : undefined}
    >
      <legend className="option-label">{label}</legend>
      {description && (
        <p id={`${id}-description`} className="option-description muted">
          {description}
        </p>
      )}
      <div className="choice-group" onKeyDown={keepOwnKeys}>
        {choices.map((choice) => (
          <label key={choice.value} className="choice">
            <input
              type="radio"
              name={id}
              value={choice.value}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
            />
            {choice.preview}
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export interface SwitchProps {
  label: string
  description?: ReactNode
  checked: boolean
  onChange(checked: boolean): void
  disabled?: boolean
}

/** An on/off option, e.g. "Accent from cover art". Exposed as a switch named by `label`. */
export function Switch({ label, description, checked, onChange, disabled }: SwitchProps) {
  const id = useId()
  return (
    <div className="option option-switch">
      <div className="option-text">
        <label htmlFor={id} className="option-label">
          {label}
        </label>
        {description && (
          <p id={`${id}-description`} className="option-description muted">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        className="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-description` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        onKeyDown={keepOwnKeys}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  )
}
