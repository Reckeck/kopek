// An account's settings (Учёт) put it into a portfolio basket, and «Корзины и доли» renames the baskets (the commands
// asset_class_assign and asset_classes_set); the shares must add up to 100.
import { test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

for (const width of [1280, 390] as const) {
  test(`an account is put into a basket and the baskets are renamed at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width })
    const id = await app.page.eval<string>(
      `${CALL} return (await call('get_store_tree')).find((node) => node.store.kind === 'bank').store.id`,
    )
    await app.at(`/stores/${id}?view=settings`, { width })
    await app.waitFor(`return document.querySelector('[data-asset-class-rows]') !== null`, 'the basket rows')
    await app.click('[data-asset-class-pick]')
    await app.waitFor(
      `return [...document.querySelectorAll('[role="option"], [role="dialog"] button')].some((el) => /Высокий риск/.test(el.textContent))`,
      'the baskets are listed',
    )
    await app.clickText('[role="option"], [role="dialog"] button', 'Высокий риск')
    await app.waitFor(
      `${CALL} return (await call('get_store_tree')).find((node) => node.store.id === ${JSON.stringify(id)}).store.asset_class === 'risky'`,
      'the account is in the risky basket',
    )
    await app.click('[data-asset-class-edit]')
    await app.waitFor(`return document.querySelector('#asset-class-form') !== null`, 'the baskets form')
    await app.screenshot(`asset-class-${width}`)
    await app.page.eval(`document.querySelector('#asset-class-form input').focus(); return true`)
    await app.type('#asset-class-form input', 'Родная')
    await app.page.eval(`document.querySelector('button[type=submit][form=asset-class-form]').click(); return true`)
    await app.waitFor(
      `${CALL} return (await call('asset_classes_get')).classes.some((cls) => cls.name === 'Родная')`,
      'the basket is renamed',
    )
  })
}
