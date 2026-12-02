import { describe, expect, it } from 'vitest'

import {
  DEFAULT_LAYOUT,
  DEFAULT_ORDER,
  HOME_BLOCKS,
  moveBlock,
  parseLayout,
  shownBlocks,
  toggleBlock,
} from './home-layout'

describe('home layout', () => {
  it('keeps the drawn order of each device by default', () => {
    expect(shownBlocks(DEFAULT_LAYOUT, 'desktop')).toEqual(DEFAULT_ORDER.desktop)
    expect(shownBlocks(DEFAULT_LAYOUT, 'phone')).toEqual(DEFAULT_ORDER.phone)
  })

  it('hides a block and moves one up', () => {
    const hidden = toggleBlock(DEFAULT_LAYOUT, 'recent', false)
    expect(shownBlocks(hidden, 'desktop')).not.toContain('recent')
    const moved = moveBlock(hidden, 'desktop', 'accounts', -1)
    expect(shownBlocks(moved, 'desktop').slice(0, 5)).toEqual(['figures', 'todo', 'taxes', 'accounts', 'upcoming'])
    expect(shownBlocks(toggleBlock(moved, 'recent', true), 'desktop')).toContain('recent')
  })

  it('does not move past the ends', () => {
    expect(moveBlock(DEFAULT_LAYOUT, 'desktop', 'figures', -1)).toBe(DEFAULT_LAYOUT)
    expect(moveBlock(DEFAULT_LAYOUT, 'desktop', 'forecast', 1)).toBe(DEFAULT_LAYOUT)
  })

  it('steps over a block the level hides', () => {
    const visible = DEFAULT_ORDER.desktop.filter((block) => block !== 'taxes')
    const moved = moveBlock(DEFAULT_LAYOUT, 'desktop', 'upcoming', -1, visible)
    expect(shownBlocks(moved, 'desktop').slice(0, 4)).toEqual(['figures', 'upcoming', 'todo', 'taxes'])
  })

  it('reads a stored layout back, dropping what it does not know and adding what is missing', () => {
    expect(parseLayout('{"order":["recent","nope","figures"],"hidden":["where","nope"]}')).toEqual({
      order: ['recent', 'figures', ...HOME_BLOCKS.filter((block) => block !== 'recent' && block !== 'figures')],
      hidden: ['where'],
    })
    expect(parseLayout('not json')).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT)
  })
})
