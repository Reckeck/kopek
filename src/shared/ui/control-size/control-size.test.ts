import { describe, expect, it } from 'vitest'

import { buttonVariants } from '@/shared/ui/button'
import { toggleVariants } from '@/shared/ui/toggle'

import { CONTROL_HEIGHT, FIELD_SIZE, textareaRows } from './control-size'

describe('control size scale', () => {
  it('is 32 / 40 / 48 px', () => {
    expect(CONTROL_HEIGHT).toEqual({ sm: 'h-8', default: 'h-10', lg: 'h-12' })
  })

  it('gives a field, a button and a toggle the same height at a size', () => {
    for (const size of ['sm', 'default'] as const) {
      const height = CONTROL_HEIGHT[size]
      expect(FIELD_SIZE[size].split(' ')).toContain(height)
      expect(buttonVariants({ size }).split(' ')).toContain(height)
      expect(toggleVariants({ size }).split(' ')).toContain(height)
    }
    expect(buttonVariants({ size: 'lg' }).split(' ')).toContain('h-12')
  })

  it('a picker trigger shares the field padding', () => {
    expect(buttonVariants({ variant: 'field' }).split(' ')).toContain('px-3')
  })

  it('keeps a textarea between 2 and 6 rows, 3 by default', () => {
    expect(textareaRows(undefined)).toBe(3)
    expect(textareaRows(1)).toBe(2)
    expect(textareaRows(4)).toBe(4)
    expect(textareaRows(20)).toBe(6)
    expect(textareaRows(Number.NaN)).toBe(3)
  })
})
