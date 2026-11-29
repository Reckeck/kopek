import { expect, test } from '../harness/app'
import { clickRow, PANEL_PAGES, PANEL_STATE } from '../layout/lib/panel-swap.mjs'

// Q85: with the detail panel open, picking a second item keeps the panel the same element (no close/open) and keeps
// the reading column and the panel at their widths: only the content swaps.
type PanelState = { same: boolean; panel: number; column: number } | null

for (const { route, row } of PANEL_PAGES as { route: string; row: string }[]) {
  test(`${route}: picking a second item swaps only the panel's content`, async ({ app }) => {
    await app.unlock()
    await app.at(route)
    await app.waitFor(`return document.querySelectorAll(${JSON.stringify(row)}).length >= 2`, 'two items')
    await app.page.eval(`window.__panelSwap = null; ${clickRow(row, 0)}`)
    await app.waitFor(`return document.querySelector('[data-detail-panel]') !== null`, 'the panel')
    const content = `return document.querySelector('[data-detail-panel-content]')`
    await app.page.eval(`window.__panelContent = document.querySelector('[data-detail-panel-content]'); return true`)
    const first = await app.page.eval<PanelState>(PANEL_STATE)
    expect(first).not.toBeNull()
    await app.page.eval(clickRow(row, 1))
    // The content is keyed by the item: a new content node means the second item is shown.
    await app.waitFor(
      `const now = (() => { ${content.replace('return ', 'return ')} })(); return now && now !== window.__panelContent`,
      'the second item',
    )
    await app.page.eval(
      `await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); return true`,
    )
    const second = await app.page.eval<PanelState>(PANEL_STATE)
    expect(second).toEqual({ same: true, panel: first?.panel, column: first?.column })
  })
}
