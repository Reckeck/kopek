import { expect, test } from '../harness/app'

const NOTIFY = `const { notify } = await import('/src/shared/lib/notify/index.ts');`

// An info toast with a description and an «Open» action took sonner's own tinted scheme under rich colours: a blue
// title on a dark tint, the action link nearly invisible, the «×» on the left over the kind's stripe (owner, 01.12).
for (const theme of ['dark', 'light'] as const) {
  test(`an info toast sits on the inverse surface with a readable action and «×» on the right (${theme})`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width: 1280, theme })
    await app.page.eval(`${NOTIFY}
      notify.info('Инфляция и ставка', { description: 'Инфляция (EUR) в ноябре 3.70% (-0.30)', action: { label: 'Открыть', onClick: () => {} } })
      notify.warning('Чекап капитала', { description: 'Подушка безопасности не выбрана', action: { label: 'Открыть', onClick: () => {} } })
      return true`)
    await app.waitFor(`return document.querySelectorAll('[data-sonner-toast]').length >= 2`, 'two toasts')
    const looks = await app.page.eval<
      { bg: string; title: string; action: string; inverseBg: string; inverseFg: string; close: string }[]
    >(`
      const probe = document.createElement('div')
      probe.style.cssText = 'background: var(--surface-inverse); color: var(--inverse-foreground)'
      document.body.append(probe)
      const inverse = getComputedStyle(probe)
      const out = [...document.querySelectorAll('[data-sonner-toast]')].map((toast) => ({
        bg: getComputedStyle(toast).backgroundColor,
        title: getComputedStyle(toast.querySelector('[data-title]')).color,
        action: getComputedStyle(toast.querySelector('[data-button]')).color,
        inverseBg: inverse.backgroundColor,
        inverseFg: inverse.color,
        close: toast.querySelector('[data-close-button]')?.closest('[data-close-button-position]')?.getAttribute('data-close-button-position')
          ?? toast.getAttribute('data-close-button-position') ?? '',
      }))
      probe.remove()
      return out`)
    await app.screenshot(`toast-kinds-${theme}`)
    for (const look of looks) {
      expect(look.bg).toBe(look.inverseBg)
      expect(look.title).toBe(look.inverseFg)
      expect(look.action).toBe(look.inverseFg)
    }
    expect(await app.exists('[data-close-button-position="top-right"]')).toBe(true)
  })
}
