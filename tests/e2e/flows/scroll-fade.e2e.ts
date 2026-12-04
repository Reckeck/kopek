import { expect, test } from '../harness/app'

const PAGE = '[data-page-scroller]'

// Owner 2026-12-05: content that continues past a scroller's edge fades there; an edge with nothing beyond stays sharp.
for (const width of [390, 1280] as const) {
  test(`the page fades only the edges that have more content, at ${width} px`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width })
    const edges = () =>
      app.page.eval<string>(
        `const el = document.querySelector('${PAGE}'); return [el.dataset.fadeTop ? 'top' : '', el.dataset.fadeBottom ? 'bottom' : ''].join('+')`,
      )
    const scrollTo = async (fraction: number, expected: string) => {
      await app.page.eval(
        `const el = document.querySelector('${PAGE}'); el.scrollTop = ${fraction} * (el.scrollHeight - el.clientHeight); return true`,
      )
      await app.waitFor(
        `const el = document.querySelector('${PAGE}'); return [el.dataset.fadeTop ? 'top' : '', el.dataset.fadeBottom ? 'bottom' : ''].join('+') === '${expected}'`,
        `fade edges ${expected}`,
      )
    }

    expect(await edges()).toBe('+bottom')
    await scrollTo(0.5, 'top+bottom')
    await scrollTo(1, 'top+')
    await scrollTo(0, '+bottom')
  })
}

test('a chip strip fades its end while there is more to scroll to', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  const strip = '[data-home-accounts-scroll]'
  await app.waitFor(
    `return document.querySelector('${strip}')?.dataset.fadeRight === 'true'`,
    'the end fade of the strip',
  )
  expect(await app.exists(`${strip}[data-fade-left]`)).toBe(false)
  await app.page.eval(`const el = document.querySelector('${strip}'); el.scrollLeft = el.scrollWidth; return true`)
  await app.waitFor(
    `const el = document.querySelector('${strip}'); return el.dataset.fadeLeft === 'true' && el.dataset.fadeRight === undefined`,
    'the start fade at the end of the strip',
  )
})
