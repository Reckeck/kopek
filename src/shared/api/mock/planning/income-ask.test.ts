import { describe, expect, it } from 'vitest'

import { mockStores, mockTransactions, newStore } from '../demo'
import { mock } from '../dispatch'
import { waits } from '../workflows/state'

const RUB: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }

/** A salary of 120 000 whose rule moves 20 000 to a deposit and asks when another amount comes (D9). */
async function askingSalary(name: string): Promise<Automation> {
  const card = newStore(name, 'bank', '#333333')
  const deposit = newStore(`${name} deposit`, 'bank', '#333333')
  mockStores.push(card, deposit)
  const template = (await mock('create_operation_template', {
    input: {
      name,
      kind: 'income',
      store_id: card.id,
      asset: RUB,
      amount: '120000',
      categories: ['salary'],
      comment: '',
      distribution: {
        rows: [
          { kind: { sum: { amount: '20000' } }, target: { store: { id: deposit.id } } },
          { kind: 'remainder', target: 'none' },
        ],
        on_other_amount: 'ask',
      },
    } satisfies OperationTemplateInput,
  })) as OperationTemplate
  const common = {
    timestamp: '2026-11-05T09:00:00Z',
    comment: '',
    categories: ['salary'],
    flow_id: null,
    contact_id: null,
  }
  const prices = { price_usd: null, fx_override: null, price: null, price_currency: null }
  const automation = (await mock('create_automation', {
    input: {
      name,
      active: true,
      schedule: { monthly: { day: 5 } },
      starts_at: '2026-11-05T09:00:00Z',
      operation_template_id: template.id,
      template: {
        type: 'topup',
        common: { ...common, ...prices },
        store_id: card.id,
        asset: RUB,
        amount: '120000',
        fee: null,
        details: {},
        from: null,
        parts: [],
      },
    },
  })) as Automation
  await mock('run_automation', { id: automation.id })
  return automation
}

async function asks(automation: Automation): Promise<TodayTodo[]> {
  const today = (await mock('get_dashboard_today')) as DashboardToday
  const all = [...today.todos]
  return all.filter((todo) => todo.kind === 'distribution' && todo.source_id === automation.id)
}

describe('BQ10 «Пришла зарплата — разложить как обычно?» like the core', () => {
  it('a run that asks is a distribution to-do with its run; the usual amount books without a mode', async () => {
    const automation = await askingSalary('Ask BQ10')
    const [todo] = await asks(automation)
    expect(todo).toMatchObject({ amount: '120000', ask: { currency: 'RUB' } })
    const before = mockTransactions.length
    await mock('confirm_distribution', { input: { run_id: todo.ask?.run_id, amount: '120000' } })
    expect(mockTransactions.length).toBeGreaterThan(before)
    expect(await asks(automation)).toEqual([])
  })

  it('«Нет» books nothing and takes the question away', async () => {
    const automation = await askingSalary('Decline BQ10')
    const [todo] = await asks(automation)
    const before = mockTransactions.length
    await mock('answer_workflow_wait', { input: { id: todo.ask?.wait_id, yes: false } })
    expect(mockTransactions.length).toBe(before)
    expect(waits.some((wait) => wait.run_id === todo.ask?.run_id)).toBe(false)
    expect(await asks(automation)).toEqual([])
  })
})
