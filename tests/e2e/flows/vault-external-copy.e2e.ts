// Settings › Backups: «Внешняя копия» opens a sheet that links a new file (or an existing one), shows where the vault
// is copied, and takes the copy off again (the commands link_vault_external / unlink_vault_external).
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const linked = `${CALL} return (await call('vault_link_status')).linked`

for (const width of [1280, 390] as const) {
  test(`the vault is linked to an external file and unlinked at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/settings?section=backups', { width })
    await app.waitFor(`return document.querySelector('[data-tour="settings-external-copy"]') !== null`, 'the row')
    expect(await app.text('[data-tour="settings-external-copy"]')).toContain('не задана')
    await app.click('[data-tour="settings-external-copy"]')
    await app.waitFor(`return document.querySelector('[data-settings-external-copy]') !== null`, 'the sheet')
    await app.screenshot(`vault-link-off-${width}`)
    await app.click('[data-vault-link-create]')
    await app.waitFor(linked, 'the vault is linked')
    await app.waitFor(`return document.querySelector('[data-settings-external-copy]') === null`, 'the sheet closes')
    expect(await app.text('[data-tour="settings-external-copy"]')).toContain('vault.wallet')
    await app.click('[data-tour="settings-external-copy"]')
    await app.waitFor(`return document.querySelector('[data-vault-link-off]') !== null`, 'the linked sheet')
    await app.screenshot(`vault-link-on-${width}`)
    await app.click('[data-vault-link-off]')
    await app.waitFor(`${CALL} return !(await call('vault_link_status')).linked`, 'the vault is unlinked')
    await app.waitFor(
      `return document.querySelector('[data-tour="settings-external-copy"]')?.textContent.includes('не задана')`,
      'the row says it is off',
    )
  })
}
