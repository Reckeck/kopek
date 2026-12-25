// The plan dialog at 1280×720 (budget leftovers, owner 19.12): both columns are reachable inside the dialog — scrolled
// to its end, no column's bottom stays cut below the dialog's body.
import { expect, test } from '../harness/app'

test('1280×720: the plan dialog shows both columns to their end', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.click('[data-bar="plan"]')
  await app.waitFor(`return document.querySelector('[data-budget-plan]') !== null`, 'the plan dialog')
  await app.page.eval(`await new Promise((done) => setTimeout(done, 400)); return true`)
  const cut = await app.page.eval<number[]>(`
    const plan = document.querySelector('[data-budget-plan]')
    let body = plan.parentElement
    while (body && body.scrollHeight <= body.clientHeight + 1) body = body.parentElement
    body.scrollTop = body.scrollHeight
    await new Promise((done) => setTimeout(done, 200))
    const bottom = body.getBoundingClientRect().bottom
    return [...plan.children].map((col) => Math.round(col.getBoundingClientRect().bottom - bottom)).filter((over) => over > 1)`)
  await app.screenshot('plan-1280x720-end')
  expect(cut).toEqual([])
})
