import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from './App'

const win = window as unknown as Record<string, unknown>

function installChromiumApis() {
  win.showDirectoryPicker = () => Promise.reject(new Error('not used'))
  win.FileSystemHandle = class {
    queryPermission() {}
    requestPermission() {}
  }
  win.FileSystemFileHandle = class {
    createWritable() {}
  }
}

afterEach(() => {
  delete win.showDirectoryPicker
  delete win.FileSystemHandle
  delete win.FileSystemFileHandle
  delete (navigator as unknown as Record<string, unknown>).brave
})

describe('REQ-NFR-001: unsupported-browser screen', () => {
  it('shows the unsupported message and the supported browsers when the API is missing', () => {
    render(<App />)
    expect(screen.getByRole('alert')).toHaveTextContent("This browser isn't supported")
    expect(screen.getByText('Google Chrome')).toBeInTheDocument()
    expect(screen.getByText('Microsoft Edge')).toBeInTheDocument()
    expect(screen.getByText('showDirectoryPicker')).toBeInTheDocument()
  })

  it('does not list Brave as supported', () => {
    render(<App />)
    expect(screen.queryByText('Brave')).not.toBeInTheDocument()
  })

  it('tells Brave users how to enable the File System Access API', () => {
    installChromiumApis()
    delete win.showDirectoryPicker
    Object.defineProperty(navigator, 'brave', { value: { isBrave: async () => true }, configurable: true })
    render(<App />)
    expect(screen.getByRole('alert')).toHaveTextContent('Brave needs one setting turned on')
    expect(screen.getByText('brave://flags/#file-system-access-api')).toBeInTheDocument()
  })

  it('shows the app shell when the API is available', async () => {
    installChromiumApis()
    render(<App />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    // No sources stored yet, so it opens on the welcome screen (REQ-SRC-006).
    expect(await screen.findByRole('heading', { name: 'Local Tune', level: 1 })).toBeInTheDocument()
  })
})
