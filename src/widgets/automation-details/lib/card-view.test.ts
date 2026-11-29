import { describe, expect, it } from 'vitest'

import { cardDo, runMoney } from './card-view'
import { cardSteps } from './card-steps'

const t = (key: string, params?: Record<string, unknown>) =>
  key === 'automationCard.do.transferContact'
    ? `перевести ${params?.sum} → ${params?.to}`
    : key === 'automationCard.step.do.transfer'
      ? `перевод ${params?.from} → ${params?.to}`
      : key
const names = {
  store: (id: string) => ({ s1: 'Тинькофф' })[id] ?? '',
  category: (key: string) => key,
  contact: (id: string) => ({ anya: 'Аня' })[id] ?? '',
}
const money = {
  amount: '30000',
  currency: 'rub',
  from_store: 's1',
  to_store: null,
  from_contact: null,
  to_contact: 'anya',
  category: null,
} as CardMoney
const card = {
  kind: 'scheme',
  trigger: { kind: 'manual' },
  asks: false,
  actions: [{ kind: 'transfer', percent: null, title: '', money }],
} as unknown as AutomationCard

const textOf = (parts: ReturnType<typeof cardDo>) =>
  parts.map((part) => ('text' in part ? part.text : '<sum>')).join('')

describe('card of a rule paying a contact (Q91)', () => {
  it('names the contact with the arrow of the rule phrase', () => {
    expect(textOf(cardDo(card, names, t))).toBe('перевести <sum> → Аня')
  })

  it('says the contact in the step line and the run row', () => {
    expect(cardSteps(card, names, t, '')[1].line).toBe('перевод Тинькофф → Аня')
    const entry = { money, at: '2026-11-01T00:00:00Z', note: '' } as unknown as JournalEntry
    expect(textOf(runMoney(entry, names))).toBe('<sum> → Аня')
  })
})
