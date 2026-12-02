import { describe, expect, it } from 'vitest'

import { namesSection, sectionOf, sectionShown } from './sections'

const off = { advanced: false, business: false, property: false }
const business = { ...off, business: true }

describe('sectionShown', () => {
  it('hides «Налоги» and «Документы» while the «Бизнес» module is off', () => {
    expect(sectionShown('taxes', off)).toBe(false)
    expect(sectionShown('documents', off)).toBe(false)
    expect(sectionShown('taxes', business)).toBe(true)
    expect(sectionShown('documents', business)).toBe(true)
  })

  it('keeps backups, protection and every other section at the simple level', () => {
    for (const id of ['appearance', 'accounting', 'vault', 'sync', 'device', 'about', 'backups', 'security'] as const) {
      expect(sectionShown(id, off)).toBe(true)
    }
  })
})

describe('sectionOf', () => {
  it('falls back to the first section for a hidden one', () => {
    expect(sectionOf('taxes', off)).toBe('appearance')
    expect(sectionOf('taxes', business)).toBe('taxes')
    expect(sectionOf('backups', off)).toBe('backups')
  })

  it('does not filter without the areas', () => {
    expect(sectionOf('taxes')).toBe('taxes')
  })
})

describe('namesSection', () => {
  it('does not name a hidden section', () => {
    expect(namesSection('documents', off)).toBe(false)
    expect(namesSection('documents', business)).toBe(true)
    expect(namesSection('nope', business)).toBe(false)
  })
})
