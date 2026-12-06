import { describe, expect, it } from 'vitest'

import { stepKey } from './tx-step'

function press(key: string, init: KeyboardEventInit = {}, target: Element = document.body): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  Object.defineProperty(event, 'target', { value: target })
  return event
}

function rootWith(dialogs: number): ParentNode {
  const root = document.createElement('div')
  for (let count = 0; count < dialogs; count += 1) {
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.dataset.state = 'open'
    root.append(dialog)
  }
  return root
}

describe('stepKey', () => {
  it('← is the previous row, → the next; other keys are not a step', () => {
    expect(stepKey(press('ArrowLeft'), false, rootWith(0))).toBe('previous')
    expect(stepKey(press('ArrowRight'), false, rootWith(0))).toBe('next')
    expect(stepKey(press('ArrowDown'), false, rootWith(0))).toBeNull()
  })

  it('leaves the key to a modifier combo, a field and a widget with arrows of its own', () => {
    expect(stepKey(press('ArrowLeft', { altKey: true }), false, rootWith(0))).toBeNull()
    expect(stepKey(press('ArrowRight', {}, document.createElement('input')), false, rootWith(0))).toBeNull()
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    const item = document.createElement('button')
    menu.append(item)
    expect(stepKey(press('ArrowRight', {}, item), false, rootWith(0))).toBeNull()
  })

  it('waits while a dialog covers the card; a card that is the dialog steps', () => {
    expect(stepKey(press('ArrowRight'), false, rootWith(1))).toBeNull()
    expect(stepKey(press('ArrowRight'), true, rootWith(1))).toBe('next')
    expect(stepKey(press('ArrowRight'), true, rootWith(2))).toBeNull()
  })

  it('a key somebody already handled is not a step', () => {
    const event = press('ArrowLeft')
    event.preventDefault()
    expect(stepKey(event, false, rootWith(0))).toBeNull()
  })
})
