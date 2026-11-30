import { describe, expect, it } from 'vitest'

import {
  fillSample,
  moveBlock,
  patchBlock,
  pushHistory,
  redoHistory,
  startHistory,
  templateProblems,
  undoHistory,
} from './template-blocks'

const block = (kind: BlockKind, text = ''): TemplateBlock => ({ kind, hidden: false, text })
const blocks = () => [block('header'), block('parties'), block('terms', 'Оплата {document.due}'), block('footer')]

describe('template-blocks', () => {
  it('moves a block within the list only', () => {
    expect(moveBlock(blocks(), 2, 1).map((entry) => entry.kind)).toEqual(['header', 'parties', 'footer', 'terms'])
    expect(moveBlock(blocks(), 0, -1)).toEqual(blocks())
  })

  it('fills known fields from the sample and keeps unknown ones', () => {
    expect(fillSample('до {document.due}, {nope.field}')).toBe('до 2026-12-15, {nope.field}')
  })

  it('finds a hidden locked block and an unknown field', () => {
    const changed = patchBlock(patchBlock(blocks(), 'header', { hidden: true }), 'footer', { text: '{bank.iban}' })
    expect(templateProblems(changed)).toEqual([
      { kind: 'header', key: 'docTemplates.lockedHidden' },
      { kind: 'footer', key: 'docTemplates.unknownField', fields: ['bank.iban'] },
    ])
    expect(templateProblems(blocks())).toEqual([])
  })

  it('undoes and redoes whole lists; a new change drops the redo', () => {
    let history = startHistory(blocks())
    history = pushHistory(history, moveBlock(history.present, 2, 1))
    history = undoHistory(history)
    expect(history.present).toEqual(blocks())
    history = redoHistory(history)
    expect(history.present[3]?.kind).toBe('terms')
    history = undoHistory(history)
    history = pushHistory(history, patchBlock(history.present, 'footer', { hidden: true }))
    expect(history.future).toEqual([])
    expect(pushHistory(history, history.present)).toBe(history)
  })
})
