import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { moneyRoutes } from './money.routes'

/**
 * The `/money` route names of the budget entry in `NAV_SECTIONS` (read as text: the app layer may not import a page's
 * internals). The section also lights up on the automations routes, which keep their own address and frame.
 */
function budgetSectionRoutes(): string[] {
  const source = readFileSync(join(process.cwd(), 'src/pages/app-shell/lib/nav-sections.ts'), 'utf8')
  const budget = source.match(/id: 'budget',[\s\S]*?routes: \[([^\]]*)\]/)
  return [...(budget?.[1] ?? '').matchAll(/'([^']+)'/g)]
    .map((match) => match[1])
    .filter((name) => name === 'money' || name.startsWith('money-'))
}

describe('money routes', () => {
  it('wrap exactly the budget section routes in the MoneySection frame, in its order', () => {
    const frame = moneyRoutes.children?.find((child) => child.children?.length)
    const tabs = (frame?.children ?? []).map((child) => child.name)
    expect(tabs).toEqual(budgetSectionRoutes())
    // The calculator is a dialog now (2026-12-02); the month, plan, utilities and calendar pages left (Q33), «Здоровье» too (Q49);
    // «Налоги» joined (v35-q11), «Операции» moved in from the top level (budget rework W2); «Итоги» replaced «Отчёты» and «Счета и напоминания» «Платежи» (budget v2).
    expect(tabs).toHaveLength(13)
    expect(tabs).not.toContain('money-calculator')
  })

  it('leaves the capital and people routes outside the frame', () => {
    const outside = (moneyRoutes.children ?? []).filter((child) => !child.children).map((child) => child.name)
    expect(outside).toEqual(['money-together', 'money-together-event'])
  })
})
