import { describe, expect, it } from 'vitest'

import { stageState } from './raise'

describe('stageState', () => {
  it('marks the stages before the running one done and the later ones waiting', () => {
    expect(stageState('backup', 'reencrypt', false)).toBe('done')
    expect(stageState('reencrypt', 'reencrypt', false)).toBe('running')
    expect(stageState('verify', 'reencrypt', false)).toBe('waiting')
  })

  it('starts on the first stage and ends with all done', () => {
    expect(stageState('backup', null, false)).toBe('running')
    expect(stageState('verify', 'backup', true)).toBe('done')
  })
})
