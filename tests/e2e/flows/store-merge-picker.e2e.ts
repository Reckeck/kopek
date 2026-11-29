import { expect, test } from '../harness/app'

/** «Карта RUB» of the demo and its bank «Тинькофф». */
const IDS = `const urlOf = (name) => performance.getEntriesByType('resource').map((entry) => entry.name).reverse().find((url) => url.includes(name)) ?? '/src/' + name
  const { mockStores } = await import(urlOf('shared/api/mock/demo.ts'))
  const card = mockStores.find((store) => store.name === 'Карта RUB')
  return [card.id, card.parent_id]`

const ROWS = `return [...document.querySelectorAll('[data-overlay="store-select"] [data-tree-row]')].map((row) => [
  row.textContent.replace(/\\s+/g, ' ').trim(), row.disabled, row.querySelector('[data-tree-note]')?.textContent.trim() ?? '',
])`

/** The rectangle of the picker's panel and of what must hold it: the dialog on a desktop, the window on a phone. */
const BOXES = `const panel = document.querySelector('[data-overlay="store-select"]')
  const dialog = document.querySelector('[data-overlay="account-change"]')
  const box = (el) => { const rect = el.getBoundingClientRect(); return [rect.left, rect.top, rect.right, rect.bottom] }
  return { panel: box(panel), dialog: box(dialog), window: [0, 0, innerWidth, innerHeight] }`

// Q102: merging a card offers its bank's own money first, keeps the card in place disabled, fits inside the dialog.
for (const width of [1280, 390] as const) {
  test(`the merge picker of a card starts with its bank, shows the card disabled and stays inside, ${width}px`, async ({
    app,
  }) => {
    await app.unlock()
    await app.at('/', { width })
    const [cardId] = await app.page.eval<[string, string]>(IDS)
    await app.at(`/stores/${cardId}`, { width })
    await app.waitFor(`return document.querySelector('[data-account-change]') !== null`, 'the account settings')
    await app.click('[data-account-change]')
    await app.waitFor(`return document.querySelector('[data-change-way="merge"]') !== null`, 'the change dialog')
    await app.click('[data-change-way="merge"]')
    await app.waitFor(
      `return document.querySelector('[data-overlay="store-select"] [data-tree-row]') !== null`,
      'the picker',
    )
    await new Promise((resolve) => setTimeout(resolve, 300))

    const rows = await app.page.eval<[string, boolean, string][]>(ROWS)
    expect(rows[0][0]).toContain('Тинькофф')
    expect(rows[0][1]).toBe(false)
    expect(rows[0][2]).toMatch(/^(на самом банке|on the bank itself)$/)
    const card = rows.find((row) => row[0].includes('Карта RUB'))
    expect(card?.[1]).toBe(true)
    expect(card?.[2]).toMatch(/^(этот счёт|this account)$/)
    expect(rows.filter((row) => row[0].startsWith('Тинькофф'))).toHaveLength(1)

    const { panel, dialog, window } = await app.page.eval<Record<string, number[]>>(BOXES)
    const holder = width === 1280 ? dialog : window
    expect(panel[0]).toBeGreaterThanOrEqual(holder[0] - 1)
    expect(panel[1]).toBeGreaterThanOrEqual(holder[1] - 1)
    expect(panel[2]).toBeLessThanOrEqual(holder[2] + 1)
    expect(panel[3]).toBeLessThanOrEqual(holder[3] + 1)
  })
}
