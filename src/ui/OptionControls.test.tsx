import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { SettingsView } from '../features/settings/SettingsView'
import { ChoiceGroup, Switch } from './OptionControls'

type Size = 'normal' | 'large'

function TestChoice({ onChange = () => {} }: { onChange?: (v: Size) => void }) {
  const [value, setValue] = useState<Size>('normal')
  return (
    <ChoiceGroup
      label="Text size"
      description="How big the text is."
      choices={[
        { value: 'normal', label: 'Normal' },
        { value: 'large', label: 'Large' },
      ]}
      value={value}
      onChange={(v) => {
        setValue(v)
        onChange(v)
      }}
    />
  )
}

function TestSwitch() {
  const [on, setOn] = useState(false)
  return <Switch label="Accent from cover art" checked={on} onChange={setOn} />
}

/** Records keys that reach the document, where the player's shortcuts listen. */
function documentKeys() {
  const keys: string[] = []
  const listener = (e: KeyboardEvent) => keys.push(e.key)
  document.addEventListener('keydown', listener)
  onTestFinished(() => document.removeEventListener('keydown', listener))
  return keys
}

describe('REQ-UI-004: option controls', () => {
  it('ChoiceGroup is a named radio group showing the chosen value, changing on click', () => {
    const onChange = vi.fn()
    render(<TestChoice onChange={onChange} />)
    const group = screen.getByRole('radiogroup', { name: 'Text size' })
    expect(group).toHaveAccessibleDescription('How big the text is.')
    expect(screen.getByRole('radio', { name: 'Normal' })).toBeChecked()

    fireEvent.click(screen.getByText('Large'))
    expect(screen.getByRole('radio', { name: 'Large' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Normal' })).not.toBeChecked()
    expect(onChange).toHaveBeenCalledWith('large')
  })

  it('ChoiceGroup keeps arrow keys and Space from the player shortcuts', () => {
    const keys = documentKeys()
    render(<TestChoice />)
    const radio = screen.getByRole('radio', { name: 'Normal' })
    for (const key of ['ArrowRight', 'ArrowDown', ' ']) fireEvent.keyDown(radio, { key })
    fireEvent.keyDown(radio, { key: 'k' })
    expect(keys).toEqual(['k'])
  })

  it('ChoiceGroup can be disabled', () => {
    render(
      <ChoiceGroup
        label="Visualizer"
        choices={[{ value: 'off', label: 'Off' }]}
        value="off"
        onChange={() => {}}
        disabled
      />,
    )
    expect(screen.getByRole('radio', { name: 'Off' })).toBeDisabled()
  })

  it('REQ-UI-027: ChoiceGroup says why it is disabled in a tooltip, not in help text', () => {
    render(
      <ChoiceGroup
        label="Visualizer"
        hint="Off because your system is set to reduce motion."
        choices={[{ value: 'off', label: 'Off' }]}
        value="off"
        onChange={() => {}}
        disabled
      />,
    )
    const group = screen.getByRole('radiogroup', { name: 'Visualizer' })
    expect(group).toHaveAttribute('title', 'Off because your system is set to reduce motion.')
    expect(group).toHaveAttribute('aria-disabled', 'true')
    expect(group).toHaveTextContent(/^VisualizerOff$/)
  })

  it('Switch is a named switch showing its state, toggled by its button and its label', () => {
    render(<TestSwitch />)
    const toggle = screen.getByRole('switch', { name: 'Accent from cover art' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByText('Accent from cover art'))
    expect(toggle).toHaveAttribute('aria-checked', 'false')
  })

  it('Switch keeps Space from the player shortcuts', () => {
    const keys = documentKeys()
    render(<TestSwitch />)
    fireEvent.keyDown(screen.getByRole('switch'), { key: ' ' })
    expect(keys).toEqual([])
  })
})

describe('REQ-UI-004: settings page', () => {
  it('shows each group under a heading, with an empty state until it has options', () => {
    render(
      <SettingsView
        groups={[
          { id: 'appearance', title: 'Appearance', options: [] },
          { id: 'other', title: 'Other', options: [TestSwitch] },
        ]}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    const appearance = screen.getByRole('region', { name: 'Appearance' })
    expect(appearance).toHaveTextContent('No options here yet.')
    const other = screen.getByRole('region', { name: 'Other' })
    expect(other).not.toHaveTextContent('No options here yet.')
    expect(screen.getByRole('switch', { name: 'Accent from cover art' })).toBeInTheDocument()
  })
})
