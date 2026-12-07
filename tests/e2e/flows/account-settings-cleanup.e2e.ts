import { expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
const into = (selector: string) =>
  `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: 'start' }); return true`
const PICK = {
  bank: `(row) => row.kind === 'bank' && !row.parent_id && !row.archived`,
  property: `(row) => row.kind === 'property' && !row.parent_id && !row.archived && !row.property?.rented`,
  sub: `(row) => Boolean(row.parent_id) && !row.archived && row.kind === 'bank'`,
} as const

// Owner 07.12 (accounts-rework W7): no switch that cannot be flipped, no fixed «Группа», one door to the change of kind.
for (const width of [390, 1280] as const) {
  for (const which of ['bank', 'property', 'sub'] as const) {
    test(`the settings of a ${which} account have no dead controls (${width})`, async ({ app }) => {
      await app.unlock({ locale: 'ru' })
      const id = await app.page.eval<string>(`${IPC} return (await call('list_stores')).find(${PICK[which]}).id`)
      await app.at(`/stores/${id}`, { width })
      await app.waitFor(`return document.querySelector('[data-account-settings]') !== null`, 'the settings')
      expect(await app.exists('[data-account-settings] [role="switch"][disabled]')).toBe(false)
      const general = await app.text('[data-tour="account-settings-general"]')
      if (which === 'property') expect(general).not.toContain('Группа')
      else {
        expect(general).toContain('Группа')
        expect(general).not.toContain('Вид')
        expect(await app.text('[data-accounting-caption]')).toContain('По группе')
      }
      // The change of kind has one door: the danger zone.
      expect(await app.exists('[data-tour="account-settings-danger"] [data-account-change]')).toBe(true)
      await app.page.eval(into('[data-tour="account-settings-general"]'))
      await app.screenshot(`w7-${which}-${width}-general`)
      await app.page.eval(into('[data-tour="account-settings-danger"]'))
      await app.screenshot(`w7-${which}-${width}-danger`)
    })
  }
}
