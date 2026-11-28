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

  // Q64: an account the card cannot name leaves no dangling arrow; a named one reads «перевод → Подушка».
  it('names where a transfer goes and drops the arrow of an unknown side', () => {
    const ru = (key: string, params?: Record<string, unknown>) =>
      key === 'automationCard.step.do.transfer' ? `перевод ${params?.from} → ${params?.to}` : key
    const line = (from: string | null, to: string | null) => {
      const money = { ...card.actions[0].money, from_store: from, to_store: to }
      const shown = { ...card, actions: [{ ...card.actions[0], money }] } as AutomationCard
      return cardSteps(shown, names, ru, '').at(-1)?.line
    }
    expect(line(null, 's2')).toBe('перевод → Подушка')
    expect(line('s1', 's2')).toBe('перевод Тинькофф → Подушка')
    expect(line('s1', null)).toBe('перевод Тинькофф')
    expect(line(null, null)).toBe('перевод')
  })

  // Q76: a salary names its employer — «доход на Тинькофф от ООО Ромашка»; a payment the one it goes to.
  it('names the contact of the template after the income or the payment', () => {
    const ru = (key: string, params?: Record<string, unknown>) =>
      ({
        'automationCard.step.do.topup': `доход на ${params?.to}`,
        'automationCard.step.do.payment': `расход с ${params?.from}`,
        'automationCard.step.contact.topup': `от ${params?.name}`,
        'automationCard.step.contact.payment': `→ ${params?.name}`,
      })[key] ?? key
    const of = (kind: string, contact?: string) => {
      const shown = { ...card, actions: [{ ...card.actions[0], kind }] } as AutomationCard
      return cardSteps(shown, names, ru, '', contact).at(-1)?.line
    }
    expect(of('topup', 'ООО Ромашка')).toBe('доход на Подушка от ООО Ромашка')
    expect(of('payment', 'ЖКХ')).toBe('расход с Тинькофф → ЖКХ')
    expect(of('topup')).toBe('доход на Подушка')
    expect(of('transfer', 'ООО Ромашка')).toBe('automationCard.step.do.transfer')
  })
})
