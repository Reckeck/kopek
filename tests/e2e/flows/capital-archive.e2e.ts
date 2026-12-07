// Owner 07.12: «добавить отображение архивированных счетов и имуществ в отдельной подкатегории». «Архив · N» closes
// «Из чего состоит»: archived accounts and archived property apart, outside the sums; «Вернуть» puts one back.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const rows = (group: string) =>
  `[...document.querySelectorAll('[data-capital-archive-group="${group}"] [data-list-row-title]')].map((row) => row.textContent.trim())`

/** A bank account and a property made for the test and archived; a loan to read under «Долги». */
async function prepare(app: App) {
  return app.page.eval<{ account: string; property: string }>(`${CALL}
    const input = (name, kind, extra = {}) => ({ name, kind, color: '', note: '', parent_id: null, sub_type: null, binding: null,
      purpose: kind === 'bank' ? 'everyday' : null, liability: null, contact_id: null, custody: null, property: null, secured_by: null,
      provider: null, margin: null, opening: null, card: null, ...extra })
    const stores = await call('list_stores')
    const made = async (name, kind, extra) => stores.find((row) => row.name === name) ?? (await call('create_store', { input: input(name, kind, extra) }))
    const account = await made('Старая карта', 'bank')
    const property = await made('Проданный байк', 'property', { property: { category: 'other', address: '', area: null, purchased_at: null, purchase_price: null, currency: 'usd' } })
    await made('Ипотека', 'liability')
    await call('archive_store', { id: account.id, archived: true })
    await call('archive_store', { id: property.id, archived: true })
    ${REFRESH}
    return { account: account.id, property: property.id }`)
}

for (const width of [1280, 390] as const) {
  test(`archived accounts and property sit under «Архив», «Вернуть» restores (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await prepare(app)
    await app.at('/capital', { width })
    await app.waitFor(`return document.querySelector('[data-capital-archive]') !== null`, 'the archive row')
    // Closed by default, and the archived are in no class.
    expect(await app.exists('[data-capital-archive-row]')).toBe(false)
    expect(
      await app.page.eval<boolean>(
        `return [...document.querySelectorAll('[data-capital-class] [data-list-row-title]')].some((row) => ['Старая карта', 'Проданный байк'].includes(row.textContent.trim()))`,
      ),
    ).toBe(false)
    expect(await app.text('[data-capital-archive-toggle]')).toContain('Архив · 2')
    // A loan is a class of its own.
    expect(await app.text('[data-capital-class="debts"] [data-list-row-title]')).toBe('Ипотека')
    await app.screenshot(`w4-capital-${width}`)

    await app.click('[data-capital-archive-toggle]')
    await app.waitFor(
      `return document.querySelectorAll('[data-capital-archive-row]').length === 2`,
      'two archived rows',
    )
    expect(await app.page.eval<string[]>(`return ${rows('accounts')}`)).toEqual(['Старая карта'])
    expect(await app.page.eval<string[]>(`return ${rows('property')}`)).toEqual(['Проданный байк'])
    await app.page.eval(
      `document.querySelector('[data-capital-archive]').scrollIntoView({ block: 'center' }); return true`,
    )
    await app.screenshot(`w4-capital-archive-${width}`)

    await app.click('[data-capital-archive-group="accounts"] [data-capital-archive-restore]')
    await app.waitFor(
      `return [...document.querySelectorAll('[data-capital-class="everyday"] [data-list-row-title]')].some((row) => row.textContent.trim() === 'Старая карта')`,
      'the account back in its class',
    )
    await app.waitFor(
      `return document.querySelectorAll('[data-capital-archive-row]').length === 1`,
      'one archived row left',
    )
    expect(await app.text('[data-capital-archive-toggle]')).toContain('Архив · 1')
    await app.click('[data-capital-archive-restore]')
    await app.waitFor(
      `return document.querySelector('[data-capital-archive]') === null`,
      'no archive row without archived accounts',
    )
  })
}
