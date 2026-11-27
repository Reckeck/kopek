import { describe, expect, it } from 'vitest'

import { cardSteps } from './card-steps'

const t = (key: string, params?: Record<string, unknown>) => `${key}${params ? JSON.stringify(params) : ''}`
const names = { store: (id: string) => ({ s1: 'Тинькофф', s2: 'Подушка' })[id] ?? '', category: (key: string) => key }

const card = {
  kind: 'scheme',
  trigger: { kind: 'transaction', tx_kind: 'topup', category: 'salary', store: 's1' },
  asks: true,
  actions: [
    {
      kind: 'transfer',
      percent: null,
      title: '',
      money: { amount: '20000', currency: 'rub', from_store: 's1', to_store: 's2' },
    },
  ],
} as unknown as AutomationCard

describe('card steps', () => {
  it('says when, asks and does, in that order, with the sum of a fixed action', () => {
    const steps = cardSteps(card, names, t, 'по событию')
    expect(steps.map((step) => step.kind)).toEqual(['when', 'ask', 'do'])
    expect(steps[0].line).toBe('automationCard.step.when.topupStoreCategory{"store":"Тинькофф","category":"salary"}')
    expect([steps[2].icon, steps[2].amount]).toEqual(['transfer', '20000'])
  })

  it('leaves out the question when it does not ask, and the sum of a share', () => {
    const shared = { ...card, asks: false, actions: [{ ...card.actions[0], percent: '10' }] }
    const steps = cardSteps(shared, names, t, '')
    expect(steps.map((step) => step.kind)).toEqual(['when', 'do'])
    expect(steps[1].amount).toBeNull()
  })

  it('reads a schedule from the when text', () => {
    const scheduled = { ...card, trigger: { kind: 'schedule' } } as unknown as AutomationCard
    expect(cardSteps(scheduled, names, t, '5-го')[0]).toMatchObject({ icon: 'schedule', line: '5-го' })
  })
})
