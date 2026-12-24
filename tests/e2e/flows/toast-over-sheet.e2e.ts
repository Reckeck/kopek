import { expect, test } from '../harness/app'

// A phone toast sits above an open sheet and never on one of its buttons (the toasts sit at the top, App.vue),
// also when the sheet has no footer and its buttons stand in the body («Песочница»).
test('390: a toast above a sheet with buttons in its body covers none of them', async ({ app }) => {
  await app.unlock()
  await app.at('/settings?section=about', { width: 390 })
  await app.clickText(
    '[data-tour="settings-about"] button, [data-tour="settings-about"] [role="button"]',
    'Песочница|Sandbox',
  )
  await app.waitFor(`return document.querySelector('[data-settings-sandbox]') !== null`, 'the sandbox sheet')
  await app.page.eval(
    `await new Promise((done) => setTimeout(done, 500))
     const { notify } = await import('/src/shared/lib/notify/index.ts'); notify.error('depositReturn.failed'); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-sonner-toast]') !== null`, 'the toast')
  await app.page.eval(`await new Promise((done) => setTimeout(done, 600)); return true`)
  await app.screenshot('toast-over-sheet-390')
  const overlaps = await app.page.eval<string[]>(
    `const toast = document.querySelector('[data-sonner-toast]').getBoundingClientRect()
     return [...document.querySelectorAll('[data-settings-sandbox] button')]
       .filter((button) => {
         const box = button.getBoundingClientRect()
         return box.left < toast.right && box.right > toast.left && box.top < toast.bottom && box.bottom > toast.top
       })
       .map((button) => button.textContent.trim())`,
  )
  expect(overlaps).toEqual([])
})
