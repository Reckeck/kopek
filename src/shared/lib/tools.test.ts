import { describe, expect, it } from 'vitest'

import { entityActions } from './entity-actions'
import { calculatorOpen, calculatorScenario, openCalculator, openRates, openTools, ratesOpen, toolsOpen } from './tools'

describe('tool dialogs', () => {
  it('opens the calculator on a fresh calculation or on a scenario', () => {
    openCalculator()
    expect(calculatorOpen.value).toBe(true)
    expect(calculatorScenario.value).toBeNull()
    openCalculator('plan-1')
    expect(calculatorScenario.value).toBe('plan-1')
  })

  it('opens the rates and the list of the tools', () => {
    openRates()
    openTools()
    expect(ratesOpen.value).toBe(true)
    expect(toolsOpen.value).toBe(true)
  })

  it('a scenario card action opens the calculator on it, with no page to go to', () => {
    const [action] = entityActions('scenario')
    expect(action?.to).toBeUndefined()
    action?.run?.({ kind: 'scenario', id: 'plan-2' })
    expect(calculatorScenario.value).toBe('plan-2')
  })
})
