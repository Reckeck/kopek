import { expect, test } from '../harness/app'

// «Доли» of a shared event (the mock's «Шашлыки»): «Изменить» opens the people and their hand-set totals.
// The mock keeps its state between tests of a run, so each width works with its own guests.
const EVENT = '/money/together/mock-event-skewers?tab=balances'
const count = (selector: string) => `return document.querySelectorAll('${selector}').length`
const inside = (selector: string, name: string, tail: string) =>
  `const hit = [...document.querySelectorAll('${selector}')].find((el) => el.textContent.includes('${name}')); ${tail}`

for (const width of [1280, 390] as const) {
  test(`people and shares of an event are edited from «Доли» at ${width}`, async ({ app }) => {
    const first = `Zoya${width}`
    const second = `Ilya${width}`
    await app.unlock()
    await app.at(EVENT, { width })
    await app.waitFor(`return document.querySelector('[data-event-people-open]') !== null`, 'the shares card')
    await app.click('[data-event-people-open]')
    await app.waitFor(`return document.querySelector('[data-event-people-edit]') !== null`, 'the people sheet')
    await app.waitFor(`${count('[data-event-share-row]')} > 0`, 'the share rows')
    const before = await app.page.eval<number>(count('[data-event-share-row]'))

    for (const name of [first, second]) {
      await app.click('[data-event-person-add]')
      await app.type('[data-picker-search] input', name)
      await app.click('[data-event-guest]')
      await app.waitFor(inside('[data-event-share-row]', name, 'return !!hit'), `${name} is in`)
    }
    expect(await app.page.eval<number>(count('[data-event-share-row]'))).toBe(before + 2)

    await app.page.eval(inside('[data-event-person]', first, 'hit.querySelector("button").click()'))
    await app.click('[data-confirm-action]')
    await app.waitFor(inside('[data-event-share-row]', first, 'return !hit'), `${first} is out`)

    await app.page.eval(
      inside('[data-event-share-row]', second, 'hit.querySelector("[data-event-make-contact]").click()'),
    )
    await app.waitFor(
      `return ![...document.querySelectorAll('[data-event-person]')].some((el) => el.textContent.includes('${second}') && el.textContent.includes('guest'))`,
      `${second} is a contact`,
    )

    const total = width === 1280 ? '1000' : '1100'
    await app.type('[data-event-share-input="vasya"]', total)
    await app.screenshot(`shared-event-edit-${width}`)
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(`return document.querySelector('[data-event-people-edit]') === null`, 'the sheet closed')
    await app.click('[data-event-people-open]')
    await app.waitFor(`return document.querySelector('[data-event-share-input="vasya"]') !== null`, 'the sheet again')
    expect((await app.value('[data-event-share-input="vasya"]')).replace(/\D/g, '')).toBe(total)
    await app.screenshot(`shared-event-edit-${width}-saved`)
  })
}
