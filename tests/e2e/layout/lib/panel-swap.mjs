// Q85 (rule 17): with the detail panel open, picking another item swaps only the panel's content. The panel stays the
// same element (no close/open), and neither it nor the reading column changes width: one fixed two-column split.

const APP = `const gp = document.querySelector('#app').__vue_app__.config.globalProperties;`

/** Pages with a panel on selection, and two items to pick one after the other. */
export const PANEL_PAGES = [
  { route: '/contacts', row: '[data-people-card="balances"] [data-debt-row]' },
  { route: '/contacts?view=contacts', row: '[data-contacts-row]' },
  { route: '/money/operations', row: '[data-tx-row] [data-tx-open]' },
  { route: '/automations', row: ':is([data-mine-row="scheme"], [data-mine-row="repeat"]) a' },
]

/** Clicks the `index`-th match of `row`; false when there is none. */
export const clickRow = (row, index) => `
  const el = document.querySelectorAll(${JSON.stringify(row)})[${index}]
  if (!el) return false
  el.scrollIntoView({ block: 'center' })
  el.click()
  return true`

/** The open panel and the column: tags the panel node, so a later read can tell whether it is the same one. */
export const PANEL_STATE = `
  const panel = document.querySelector('[data-detail-panel]')
  const column = panel?.closest('[data-page-columns]')?.querySelector(':scope > [data-page-column]')
  if (!panel || !column) return null
  const same = window.__panelSwap === panel
  window.__panelSwap = panel
  return { same, panel: Math.round(panel.getBoundingClientRect().width), column: Math.round(column.getBoundingClientRect().width) }`

/** Opens the first item, then the second, and returns what moved or remounted. */
export async function panelSwap(page, pages = PANEL_PAGES) {
  const problems = []
  for (const { route, row } of pages) {
    await page.eval(`${APP} await gp.$router.push(${JSON.stringify(route)}); window.__panelSwap = null; return true`)
    await page.sleep(900)
    if (!(await page.eval(clickRow(row, 0)))) {
      problems.push(`${route}: no ${row} to pick`)
      continue
    }
    await page.sleep(700)
    const first = await page.eval(PANEL_STATE)
    if (!first) {
      problems.push(`${route}: picking ${row} opened no [data-detail-panel] beside [data-page-column]`)
      continue
    }
    if (!(await page.eval(clickRow(row, 1)))) {
      problems.push(`${route}: no second ${row} to pick`)
      continue
    }
    await page.sleep(700)
    const second = await page.eval(PANEL_STATE)
    if (!second) problems.push(`${route}: the panel closed when another item was picked`)
    else {
      if (!second.same) problems.push(`${route}: the panel remounts when another item is picked`)
      if (second.panel !== first.panel) problems.push(`${route}: the panel changes width ${first.panel} → ${second.panel}`)
      if (second.column !== first.column) problems.push(`${route}: the column changes width ${first.column} → ${second.column}`)
    }
  }
  await page.eval(`${APP} await gp.$router.push('/'); return true`)
  return problems
}
