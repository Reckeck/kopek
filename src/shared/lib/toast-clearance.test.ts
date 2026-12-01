import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installToastClearance } from './toast-clearance'

const WINDOW_HEIGHT = 800

function place(node: HTMLElement, top: number, bottom: number) {
  vi.spyOn(node, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  vi.spyOn(node, 'getBoundingClientRect').mockReturnValue({ top, bottom } as DOMRect)
}

function layer(top: number, bottom: number, withFooter: number | null): HTMLElement {
  const dialog = document.createElement('div')
  dialog.setAttribute('role', 'dialog')
  place(dialog, top, bottom)
  if (withFooter !== null) {
    const footer = document.createElement('div')
    footer.dataset.slot = 'dialog-footer'
    place(footer, withFooter, bottom)
    dialog.append(footer)
  }
  document.body.append(dialog)
  return dialog
}

async function toastBottom(): Promise<string> {
  const stop = installToastClearance()
  await vi.advanceTimersByTimeAsync(400)
  const value = document.documentElement.style.getPropertyValue('--toast-bottom')
  stop()
  return value
}

describe('toast-clearance', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('innerHeight', WINDOW_HEIGHT)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it('sits in the corner with no layer open', async () => {
    expect(await toastBottom()).toBe('16px')
  })

  it("sits above the open sheet's footer", async () => {
    layer(400, WINDOW_HEIGHT, 700)
    expect(await toastBottom()).toBe('112px')
  })

  it('sits above the top edge of a sheet with no footer, its buttons stand in the body', async () => {
    layer(500, WINDOW_HEIGHT, null)
    expect(await toastBottom()).toBe('312px')
  })

  it('leaves a centred dialog without a footer alone', async () => {
    layer(200, 600, null)
    expect(await toastBottom()).toBe('16px')
  })

  it('leaves a sheet that fills the window alone', async () => {
    layer(0, WINDOW_HEIGHT, null)
    expect(await toastBottom()).toBe('16px')
  })
})
