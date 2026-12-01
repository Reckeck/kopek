// Settings › Device: «Быстрая операция» sets the global key of «+ Операция», refuses a taken one under the field, and
// turns it off. A phone has no such key: the row is not there.
import { expect, test } from '../harness/app'

const CLIENT = `const provides = document.querySelector('#app').__vue_app__._context.provides
  const client = Reflect.ownKeys(provides).map((key) => provides[key]).find((value) => typeof value?.setQueryData === 'function')`
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

test('the quick-add key is set, refused when taken and turned off at 1280', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=device', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tour="settings-quick-add"]') !== null`, 'the row')
  await app.click('[data-tour="settings-quick-add"]')
  await app.waitFor(
    `return document.querySelector('[data-settings-quick-add] code') !== null`,
    'the compositor line (the mock has no global keys)',
  )
  await app.screenshot('quick-add-wayland-1280')
  await app.page.eval(`${CLIENT}
  client.setQueryData(['shortcut-support'], { global_keys: true, launch_command: 'kopek --quick-add' }); return true`)
  await app.waitFor(`return document.querySelector('#quick-add-shortcut') !== null`, 'the field')
  await app.click('[data-quick-add-save]')
  await app.waitFor(
    `return Boolean(document.querySelector('[data-settings-quick-add] .text-destructive'))`,
    'an empty key is asked for',
  )
  await app.page.eval(
    `const field = document.querySelector('#quick-add-shortcut'); field.focus(); field.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', key: 'n', ctrlKey: true, altKey: true, bubbles: true, cancelable: true })); return true`,
  )
  await app.waitFor(
    `return document.querySelector('#quick-add-shortcut').value === 'CmdOrCtrl+Alt+N'`,
    'the combination is written',
  )
  await app.screenshot('quick-add-shortcut-1280')
  await app.click('[data-quick-add-save]')
  await app.waitFor(
    `${CALL} return (await call('get_app_settings')).quick_add_shortcut === 'CmdOrCtrl+Alt+N'`,
    'the key is saved',
  )
  await app.waitFor(
    `return document.querySelector('[data-tour="settings-quick-add"]')?.textContent.includes('Alt')`,
    'the row shows it',
  )
  await app.click('[data-tour="settings-quick-add"]')
  await app.waitFor(`return document.querySelector('[data-quick-add-off]') !== null`, 'the sheet again')
  await app.click('[data-quick-add-off]')
  await app.waitFor(`${CALL} return (await call('get_app_settings')).quick_add_shortcut === null`, 'the key is off')
})

test('a phone has no quick-add key row at 390', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=device', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tour="settings-device"]') !== null`, 'the keys card')
  expect(await app.exists('[data-tour="settings-quick-add"]')).toBe(false)
  await app.screenshot('quick-add-shortcut-390')
})
