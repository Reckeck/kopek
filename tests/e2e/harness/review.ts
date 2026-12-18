import type { App } from './app'

/**
 * «Итоги» draws its lower blocks only when they come near the screen (`ReviewLazy`). Scrolls the lazy cells into view,
 * one per poll, until `selector` is in the page, then brings it to the top of the screen.
 */
export async function reveal(app: App, selector: string, what: string): Promise<void> {
  await app.waitFor(
    `const found = document.querySelector(${JSON.stringify(selector)})
     if (found) { found.scrollIntoView({ block: 'start' }); return true }
     const cells = [...document.querySelectorAll('[class~="empty:hidden"]')]
     window.__revealAt = ((window.__revealAt ?? -1) + 1) % Math.max(cells.length, 1)
     cells[window.__revealAt]?.scrollIntoView({ block: 'center' })
     return false`,
    what,
  )
}

/** Whether the page has no sideways scroll (owner rule). */
export const fitsWidth = (app: App): Promise<boolean> =>
  app.page.eval<boolean>(`return document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth`)
