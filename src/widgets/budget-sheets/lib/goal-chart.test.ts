import { describe, expect, it } from 'vitest'

import { GOAL_CHART, goalGeometry, goalMonthAt, goalStep } from './goal-chart'

const series = [
  { month: '2026-05', value: 10000 },
  { month: '2026-08', value: 20000 },
  { month: '2026-11', value: 48000 },
]

describe('goalStep', () => {
  it('splits a 180 000 target into four 50 000 steps', () => {
    expect(goalStep(180000)).toBe(50000)
    expect(goalStep(5000)).toBe(2000)
  })
})

describe('goalGeometry', () => {
  const chart = goalGeometry({
    series,
    end: '2027-07',
    target: 180000,
    needed: true,
    pace: 9500,
    width: 400,
    height: 210,
  })
  it('puts the ticks from 200 тыс to zero', () => {
    expect(chart?.ticks.map((tick) => tick.value)).toEqual([200000, 150000, 100000, 50000, 0])
    expect(chart?.zero).toBe(210 - GOAL_CHART.bottom)
  })
  it('draws the needed pace to the target at the end and the current one short of it', () => {
    expect(chart?.needed.endsWith(`L${400 - GOAL_CHART.right},${chart.goal}`)).toBe(true)
    expect(chart?.current).toMatch(/^M[\d.]+,[\d.]+L[\d.]+,[\d.]+$/)
    expect(chart?.current.endsWith(`,${chart.goal}`)).toBe(false)
  })
  it('names the start, now, half way and the end', () => {
    expect(chart?.months.map((tick) => tick.month)).toEqual(['2026-05', '2026-11', '2027-03', '2027-07'])
    expect(chart?.months.at(-1)?.last).toBe(true)
  })
  it('stops the current pace where it reaches the target', () => {
    const fast = goalGeometry({
      series,
      end: '2027-07',
      target: 180000,
      needed: false,
      pace: 66000,
      width: 400,
      height: 210,
    })
    expect(fast?.current.endsWith(`,${fast.goal}`)).toBe(true)
    expect(fast?.needed).toBe('')
  })
  it('is nothing without a series', () => {
    expect(
      goalGeometry({ series: [], end: '2027-07', target: 1, needed: true, pace: 0, width: 400, height: 210 }),
    ).toBeNull()
  })
})

describe('goalMonthAt', () => {
  it('snaps to a lived month', () => {
    expect(goalMonthAt(GOAL_CHART.left, 14, 7, 400)).toBe(0)
    expect(goalMonthAt(400, 14, 7, 400)).toBe(6)
  })
})
