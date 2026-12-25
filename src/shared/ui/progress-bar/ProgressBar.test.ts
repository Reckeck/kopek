import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ProgressBar from './ProgressBar.vue'

describe('ProgressBar marker', () => {
  it('draws no marker by default', () => {
    expect(
      mount(ProgressBar, { props: { value: 40 } })
        .find('[data-progress-marker]')
        .exists(),
    ).toBe(false)
  })

  it('puts the limit tick at its percent, clamped', () => {
    const at = (marker: number) =>
      mount(ProgressBar, { props: { value: 40, marker } })
        .find('[data-progress-marker]')
        .attributes('style')
    expect(at(80)).toContain('left: 80%')
    expect(at(150)).toContain('left: 100%')
  })
})

describe('ProgressBar overflow', () => {
  it('splits the fill at the marker: tone before it, destructive after', () => {
    const wrapper = mount(ProgressBar, { props: { value: 80, marker: 50, overflow: true } })
    expect(wrapper.find('[data-progress-over]').attributes('style')).toContain('left: 50%')
    expect(wrapper.find('[data-progress-over] > div').attributes('style')).toContain('translateX(-40%)')
  })

  it('draws no overflow layer under the marker or without the flag', () => {
    expect(
      mount(ProgressBar, { props: { value: 40, marker: 50, overflow: true } })
        .find('[data-progress-over]')
        .exists(),
    ).toBe(false)
    expect(
      mount(ProgressBar, { props: { value: 80, marker: 50 } })
        .find('[data-progress-over]')
        .exists(),
    ).toBe(false)
  })
})
