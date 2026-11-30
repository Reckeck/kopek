import { describe, expect, it } from 'vitest'

import { templateInputOf, templatesOfKind } from './template-input'

const template = (name: string, kind: TemplateKind, archived = false): OperationTemplate => ({
  id: name,
  name,
  archived,
  created_at: '2026-11-01T00:00:00Z',
  kind,
  categories: [],
  comment: '',
})

describe('operation templates', () => {
  it('the quick add offers the live templates of its kind, by name', () => {
    const all = [
      template('Зарплата', 'income'),
      template('Аванс', 'income'),
      template('Аренда', 'expense'),
      template('Old', 'income', true),
    ]
    expect(templatesOfKind(all, 'topup').map((entry) => entry.name)).toEqual(['Аванс', 'Зарплата'])
    expect(templatesOfKind(all, 'payment').map((entry) => entry.name)).toEqual(['Аренда'])
  })

  it('a template as input drops what the vault owns', () => {
    expect(templateInputOf(template('Аванс', 'income'))).toEqual({
      name: 'Аванс',
      kind: 'income',
      categories: [],
      comment: '',
    })
  })
})
