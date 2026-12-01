import type { App } from '../harness/app'

export const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** A real mouse click in the middle of the first element matching `selector` (a menu opens on the pointer). */
export async function press(app: App, selector: string) {
  await app.waitFor(`return document.querySelector(${JSON.stringify(selector)}) !== null`, `${selector} to exist`)
  const [left, top] = await app.page.eval<
    [number, number]
  >(`const el = document.querySelector(${JSON.stringify(selector)})
    el.scrollIntoView({ block: 'center' })
    const rect = el.getBoundingClientRect()
    return [Math.round(rect.left + rect.width / 2), Math.round(rect.top + rect.height / 2)]`)
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    })
}

/** The items of an open «⋯»: a dropdown's on a desktop, the sheet's buttons on a phone. */
const ITEMS = `[...document.querySelectorAll('[role="menuitem"], [data-action-sheet] button')]`

/** Open the «⋯» at `trigger` and pick the item whose text matches `pattern`: pressed again while the page still loads. */
export async function pickMenuItem(app: App, trigger: string, pattern: string) {
  const shown = `return ${ITEMS}.some((el) => new RegExp(${JSON.stringify(pattern)}).test(el.textContent.trim()))`
  for (let attempt = 1; ; attempt++) {
    await press(app, trigger)
    const found = await app.waitFor(shown, 'the menu item', 3000).then(
      () => true,
      () => false,
    )
    if (found) break
    await app.press('Escape')
    if (attempt === 4) throw new Error(`no menu item /${pattern}/`)
  }
  await app.clickText('[role="menuitem"], [data-action-sheet] button', pattern)
}

/** The editor's «⋯» in the head of an automation (a panel on a desktop, a sheet on a phone). */
export const EDITOR_MENU = '[data-automation-editor-head] button:not([data-automation-editor-close])'

/** The id of a payment of the demo's ledger: `index` keeps the scenarios of one run apart. */
export const paymentId = (app: App, index = 0) =>
  app.page.eval<string>(`${CALL}
    return (await call('list_transactions', {})).filter((entry) => 'payment' in entry)[${index}].payment.meta.id`)

/** The operation's card, opened as a click on a row opens it. */
export async function openCard(app: App, id: string) {
  await app.page.eval(`${CALL}
    const { openTxDetails } = await import('/src/shared/lib/tx-details.ts')
    openTxDetails((await call('list_transactions', {})).find((entry) => entry.payment?.meta.id === '${id}'))
    return true`)
  await app.waitFor(`return document.querySelector('[data-tx-card-body]') !== null`, 'the operation card')
}

/** A real right click (the browser sends `contextmenu`) in the middle of the first element matching `selector`. */
export async function rightClick(app: App, selector: string) {
  const [left, top] = await app.page.eval<
    [number, number]
  >(`const el = document.querySelector(${JSON.stringify(selector)})
    el.scrollIntoView({ block: 'center' })
    const rect = el.getBoundingClientRect()
    return [Math.round(rect.left + Math.min(rect.width / 2, 160)), Math.round(rect.top + rect.height / 2)]`)
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'right',
      buttons: 2,
      clickCount: 1,
    })
}
