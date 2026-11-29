import { describe, expect, it } from 'vitest'

import { priceName, regularName, setAsideName, toContactLabel, watchName } from './goal-name'

const WORDS: Record<string, string> = {
  'automationGoals.name.day': '{day}-го',
  'automationGoals.name.share': '{share}%',
  'automationGoals.name.fromIncome': '{part} с дохода',
  'automationGoals.name.below': 'Остаток {store} < {sum}',
  'automationGoals.name.above': 'Остаток {store} > {sum}',
  'schedule.weekday.1': 'вторник',
  'automationGoals.name.toContact': '{name}',
}
const t = (key: string, params: Record<string, unknown> = {}) =>
  (WORDS[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]))

describe('goal names', () => {
  it('names a regular transfer to a person in the dative (Q120)', () => {
    const label = toContactLabel({ name: 'Мама', person: true, locale: 'ru' }, t)
    expect(label).toBe('Маме')
    expect(regularName({ label, sum: '30 000 ₽', when: 'm27' }, t)).toBe('Маме · 30 000 ₽ · 27-го')
    expect(toContactLabel({ name: 'Мария', person: true, locale: 'ru' }, t)).toBe('Марии')
    expect(toContactLabel({ name: 'Иван', person: true, locale: 'ru' }, t)).toBe('Иван')
    expect(toContactLabel({ name: 'Анна Петрова', person: true, locale: 'ru' }, t)).toBe('Анна Петрова')
    expect(toContactLabel({ name: 'Ромашка', person: false, locale: 'ru' }, t)).toBe('Ромашка')
    expect(toContactLabel({ name: 'Mama', person: true, locale: 'en' }, t)).toBe('Mama')
  })

  it('names a repeat by what, how much and the day', () => {
    expect(regularName({ label: 'Интернет', sum: '99 ₽', when: 'm21' }, t)).toBe('Интернет · 99 ₽ · 21-го')
    expect(regularName({ label: 'Кружок', sum: '', when: 'w1' }, t)).toBe('Кружок · вторник')
  })

  it('names a set-aside by its share and target', () => {
    expect(setAsideName({ share: '10', sum: '', category: '', target: 'Подушка' }, t)).toBe('10% с дохода → Подушка')
    expect(setAsideName({ share: '', sum: '5 000 ₽', category: 'Зарплата', target: 'Подушка' }, t)).toBe(
      '5 000 ₽ · Зарплата → Подушка',
    )
  })

  it('names a balance watch', () => {
    expect(watchName({ store: 'Карта', sum: '1 000 ₽' }, t)).toBe('Остаток Карта < 1 000 ₽')
    expect(watchName({ store: 'Карта', sum: '50 000 ₽', above: true }, t)).toBe('Остаток Карта > 50 000 ₽')
    expect(priceName({ asset: 'BTC', price: '100 000 $', above: true })).toBe('BTC > 100 000 $')
  })
})
