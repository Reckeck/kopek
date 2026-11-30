import { describe, expect, it } from 'vitest'

import ru from '@/shared/config/i18n/locales/parts/automations-manager.ru.json'

import { schemeSteps } from './scheme-steps'
import { phrase, phraseText } from './step-phrase'

const texts: Record<string, string> = {
  ...ru,
  'automationCard.when.monthly': '{day}-го',
  'automationCard.when.manual': 'вручную',
}
const t = (key: string, params?: Record<string, unknown>) =>
  (texts[key] ?? key).replace(/\{(\w+)\}/g, (_all, name: string) => String(params?.[name] ?? ''))
const names = {
  store: (id: string) => ({ s1: 'Тинькофф', s2: 'Подушка' })[id] ?? '',
  category: (key: string) => ({ salary: 'Зарплата', food: 'Продукты' })[key] ?? key,
  contact: (id: string) => ({ anya: 'Аня' })[id] ?? '',
}
const money = (over: Partial<CardMoney>): CardMoney => ({
  amount: null,
  currency: null,
  from_store: null,
  to_store: null,
  to_contact: null,
  from_contact: null,
  category: null,
  ...over,
})
const card = (over: Partial<AutomationCard>) =>
  ({
    kind: 'scheme',
    id: 'w1',
    schedule: null,
    workday: 'none',
    follows: null,
    asks: false,
    actions: [],
    ...over,
  }) as AutomationCard
const node = (id: string, kind: string, params: Record<string, unknown> = {}) =>
  ({ id, kind, params, position: { x: 0, y: 0 }, disabled: false, label: '' }) as unknown as WorkflowNode
const wire = (from: string, fromPort: string, to: string, toPort: string) =>
  ({ id: `${from}-${to}`, from, from_port: fromPort, to, to_port: toPort }) as WorkflowEdge
const graph = (nodes: WorkflowNode[], edges: WorkflowEdge[] = []) => ({ version: 1, nodes, edges, comments: [] })
const lines = (steps: ReturnType<typeof schemeSteps>) => steps.map((step) => `${step.title}: ${phraseText(step.parts)}`)

describe('scheme steps (Q130)', () => {
  it('reads a schedule that asks and books an expense', () => {
    const shown = card({
      trigger: { kind: 'schedule' },
      schedule: { monthly: { day: 21 } } as Schedule,
      asks: true,
      actions: [
        {
          kind: 'payment',
          percent: null,
          title: '',
          money: money({ amount: '99', currency: 'rub', from_store: 's1', category: 'food' }),
        },
      ],
    })
    const steps = schemeSteps(shown, null, names, t)
    expect(lines(steps)).toEqual([
      'Когда: 21-го',
      'Тогда: спросить вас перед записью',
      'Тогда: расход с Тинькофф · Продукты',
    ])
    expect([steps[2].amount, steps[2].currency]).toEqual(['99', 'rub'])
    expect(steps[2].parts.filter((part) => 'link' in part)).toEqual([
      { text: 'Тинькофф', link: { kind: 'store', id: 's1' } },
      { text: 'Продукты', link: { kind: 'category', id: 'food' } },
    ])
  })

  it('says a sum without an asset in its account currency, else in the base one', () => {
    const shown = (from: string) =>
      card({
        trigger: { kind: 'manual' },
        actions: [{ kind: 'payment', percent: null, title: '', money: money({ amount: '99', from_store: from }) }],
      })
    const kept = { ...names, storeCurrency: (id: string) => (id === 's1' ? 'RUB' : null) }
    expect(schemeSteps(shown('s1'), null, kept, t).at(-1)).toMatchObject({ amount: '99', currency: 'rub' })
    expect(schemeSteps(shown('s2'), null, kept, t).at(-1)).toMatchObject({ amount: '99', currency: null })
  })

  it('reads an income share handed to a contact', () => {
    const shown = card({
      trigger: { kind: 'transaction', tx_kind: 'topup', category: 'salary', store: 's1' },
      actions: [{ kind: 'transfer', percent: '10', title: '', money: money({ from_store: 's1', to_contact: 'anya' }) }],
    })
    const steps = schemeSteps(shown, null, names, t)
    expect(lines(steps)).toEqual(['Когда: на Тинькофф приходит «Зарплата»', 'Тогда: перевод Тинькофф → Аня'])
    expect([steps[1].share, steps[1].amount]).toEqual(['10', null])
    expect(steps[1].parts.at(-1)).toEqual({ text: 'Аня', link: { kind: 'contact', id: 'anya' } })
  })

  it('reads a balance alert with its once-a-day condition', () => {
    const shown = card({
      trigger: { kind: 'other', node_kind: 'trigger.balance' },
      actions: [{ kind: 'notify', percent: null, title: '', money: money({}) }],
    })
    const scheme = graph(
      [
        node('low', 'trigger.balance', { store: { store: 's2' }, condition: 'below', value: '5000' }),
        node('once', 'logic.throttle', { hours: '24' }),
        node('tell', 'action.notify', { title: '' }),
      ],
      [wire('low', 'out', 'once', 'in'), wire('once', 'out', 'tell', 'in')],
    )
    expect(lines(schemeSteps(shown, scheme, names, t))).toEqual([
      'Когда: остаток на Подушка опускается до 5000',
      'Если: не чаще раза в 24 ч',
      'Тогда: уведомление',
    ])
  })

  it('says the condition a branch or a guard is wired to', () => {
    const shown = card({ trigger: { kind: 'manual' } })
    const scheme = graph(
      [
        node('day', 'data.workday'),
        node('branch', 'logic.branch'),
        node('budget', 'data.budget'),
        node('over', 'logic.compare', { op: 'gte', b: '90' }),
        node('guard', 'logic.guard'),
      ],
      [
        wire('day', 'weekend', 'branch', 'condition'),
        wire('budget', 'used', 'over', 'a'),
        wire('over', 'result', 'guard', 'condition'),
      ],
    )
    expect(lines(schemeSteps(shown, scheme, names, t))).toEqual([
      'Когда: вручную',
      'Если: выходной',
      'Если: израсходовано бюджета, % ≥ 90',
      'Тогда: ничего не делает',
    ])
  })
})

describe('step phrase', () => {
  it('leaves no arrow or preposition of an unknown place', () => {
    const say = (key: string, from: string | null, to: string | null) =>
      phraseText(
        phrase(
          key,
          {
            from: from ? { ref: { kind: 'store', id: from }, name: names.store(from) } : '',
            to: to ? { ref: { kind: 'store', id: to }, name: names.store(to) } : '',
          },
          t,
        ),
      )
    expect(say('automationCard.step.do.transfer', null, 's2')).toBe('перевод → Подушка')
    expect(say('automationCard.step.do.transfer', 's1', null)).toBe('перевод Тинькофф')
    expect(say('automationCard.step.do.payment', null, null)).toBe('расход')
    expect(say('automationCard.step.do.topup', null, 's2')).toBe('доход на Подушка')
  })
})
