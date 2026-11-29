import { describe, expect, it } from 'vitest'

import { initialsOf } from './initials-avatar.constants'

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('Alexey Petrov')).toBe('AP')
    expect(initialsOf('Анна Сергеевна Котова')).toBe('АС')
    expect(initialsOf('Мама')).toBe('М')
  })

  it('leaves out the legal form and the quotes of a company', () => {
    expect(initialsOf('ООО «Рассвет»')).toBe('Р')
    expect(initialsOf('ООО "Ромашка Плюс"')).toBe('РП')
    expect(initialsOf('ИП Иванов Иван')).toBe('ИИ')
    expect(initialsOf('Рассвет, ООО')).toBe('Р')
    expect(initialsOf('Acme Ltd.')).toBe('A')
  })

  it('keeps a name that is only a legal form or punctuation', () => {
    expect(initialsOf('ООО')).toBe('О')
    expect(initialsOf('  ')).toBe('-')
    expect(initialsOf('«»')).toBe('-')
  })
})
