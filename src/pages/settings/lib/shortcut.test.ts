import { describe, expect, it } from 'vitest'

import { combinationOf } from './shortcut'

const keys = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false }

describe('combinationOf', () => {
  it('writes modifiers in the order the backend parses', () => {
    expect(combinationOf({ ...keys, code: 'KeyN', ctrlKey: true, altKey: true })).toBe('CmdOrCtrl+Alt+N')
    expect(combinationOf({ ...keys, code: 'Digit1', shiftKey: true, metaKey: true })).toBe('Shift+Super+1')
  })
  it('waits while only a modifier is down', () => {
    expect(combinationOf({ ...keys, code: 'ControlLeft', ctrlKey: true })).toBeNull()
  })
})
