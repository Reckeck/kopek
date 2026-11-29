import { describe, expect, it } from 'vitest'

import { orderEntityMenu } from './use-entity-menu'

const item = (id: string, extra = {}) => ({ id, label: id, ...extra })
const shape = (list: ReturnType<typeof orderEntityMenu>) =>
  list.map((action) => `${action.separated ? '|' : ''}${action.id}`)

describe('orderEntityMenu', () => {
  it('puts the row’s own actions after «Открыть», the card’s after them, a delete last', () => {
    const menu = orderEntityMenu(
      [item('open')],
      [item('toggle'), item('delete', { destructive: true })],
      [item('operations'), item('pin')],
    )
    expect(shape(menu)).toEqual(['open', 'toggle', '|operations', 'pin', '|delete'])
  })

  it('draws no separator above the card’s actions when the row has none of its own', () => {
    expect(shape(orderEntityMenu([item('open')], [], [item('operations')]))).toEqual(['open', 'operations'])
  })

  it('moves the card’s own delete below its pin', () => {
    const menu = orderEntityMenu(
      [item('open')],
      [],
      [item('operations'), item('pin'), item('delete', { destructive: true })],
    )
    expect(shape(menu)).toEqual(['open', 'operations', 'pin', '|delete'])
  })
})
