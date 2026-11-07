import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { registerServiceWorker, updateStore } from '../platform/serviceWorker'
import { UpdatePrompt } from './UpdatePrompt'

beforeEach(() => updateStore.setState({ updateReady: false }))

describe('REQ-UI-011: install as an app and work offline (update message)', () => {
  it('shows nothing until a new version is ready', () => {
    render(<UpdatePrompt />)
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument()
    act(() => updateStore.setState({ updateReady: true }))
    expect(screen.getByText('A new version of Local Tune is available.')).toBeInTheDocument()
  })

  it('"Reload" activates the new version; "Later" hides the message', () => {
    const update = vi.fn(async () => {})
    registerServiceWorker({ registerSW: () => update, reload: vi.fn(), container: undefined })
    render(<UpdatePrompt />)
    act(() => updateStore.setState({ updateReady: true }))

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(update).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument()
  })
})
