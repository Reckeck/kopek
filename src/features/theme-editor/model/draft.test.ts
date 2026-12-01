// check-ui-ignore raw-color: the swatch fallback is asserted as a literal
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { builtinThemes } from '@/shared/lib/theme/registry'
import { dracula } from '@/shared/lib/theme/themes/dracula'
import { THEME_TOKENS } from '@/shared/lib/theme/tokens'

import {
  createDraft,
  draftText,
  fieldProblems,
  radiusRem,
  remText,
  saveDraft,
  swatchColor,
  TOKEN_GROUPS,
  validateDraft,
} from './draft'

describe('token groups', () => {
  it('cover every whitelisted token exactly once, in the seven groups', () => {
    expect(TOKEN_GROUPS.map((group) => group.id)).toEqual([
      'surfaces',
      'text',
      'status',
      'money',
      'chart',
      'sidebar',
      'radius',
    ])
    const listed = TOKEN_GROUPS.flatMap((group) => group.tokens)
    expect([...listed].sort()).toEqual([...THEME_TOKENS].sort())
  })

  it('give no font control', () => {
    expect(TOKEN_GROUPS.flatMap((group) => group.tokens).some((token) => token.includes('font'))).toBe(false)
  })
})

describe('createDraft', () => {
  it('copies every built-in theme without sharing its tokens', () => {
    for (const theme of builtinThemes) {
      const draft = createDraft(theme)
      expect(draft.tokens).toEqual(theme.tokens)
      expect(draft.tokens).not.toBe(theme.tokens)
      expect(draft.fromUrl).toBe(false)
    }
  })

  it('marks a URL theme', () => {
    expect(createDraft(dracula, { source: 'url' }).fromUrl).toBe(true)
    expect(createDraft(dracula, { source: 'editor' }).fromUrl).toBe(false)
  })
})

describe('validation', () => {
  it('accepts a copy of a built-in theme', () => {
    const result = validateDraft(createDraft(dracula))
    expect(result.errors).toEqual([])
    expect(result.theme?.name).toBe(dracula.name)
  })

  it('points at the invalid field', () => {
    const draft = createDraft(dracula)
    draft.tokens['--card'] = 'not-a-colour'
    draft.tokens['--radius'] = '3rem'
    const problems = fieldProblems(validateDraft(draft))
    expect([...problems.keys()].sort()).toEqual(['--card', '--radius'])
  })

  it('lists failing pairs live', () => {
    const draft = createDraft(dracula)
    draft.tokens['--muted-foreground'] = draft.tokens['--background']
    const result = validateDraft(draft)
    expect(result.errors).toEqual([])
    expect(result.contrast.some((pair) => pair.foreground === '--muted-foreground')).toBe(true)
  })
})

describe('radius helpers', () => {
  it('reads rem and px, clamps to 0..2 and survives garbage', () => {
    expect(radiusRem('0.5rem')).toBe(0.5)
    expect(radiusRem('8px')).toBe(0.5)
    expect(radiusRem('5rem')).toBe(2)
    expect(radiusRem('wide')).toBe(0)
    expect(remText(0.55)).toBe('0.55rem')
  })

  it('gives a fallback swatch for an unreadable colour', () => {
    expect(swatchColor('#fff')).toBe('#ffffff')
    expect(swatchColor('nope')).toBe('#000000')
  })
})

describe('saveDraft', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    vi.mocked(call).mockImplementation(async (command: string) => {
      if (command === 'theme_save') return { id: 'theme-1' }
      if (command === 'theme_list') return []
      throw new Error(`unexpected ${command}`)
    })
  })
  const saved = () => {
    const found = vi.mocked(call).mock.calls.find(([command]) => command === 'theme_save')
    if (!found) throw new Error('theme_save was not called')
    return (found[1] as { input: Record<string, unknown> }).input
  }

  it('stores a clean draft as a local editor theme without a URL', async () => {
    await saveDraft(createDraft(dracula, { source: 'url' }), false)
    expect(saved()).toMatchObject({
      source: 'editor',
      url: null,
      fetchedAt: null,
      mode: 'dark',
      contrastWarning: false,
    })
    expect(String(saved().text)).toBe(draftText(createDraft(dracula)))
  })

  it('refuses a contrast warning unless accepted, then keeps the flag', async () => {
    const draft = createDraft(dracula)
    draft.tokens['--muted-foreground'] = draft.tokens['--background']
    await expect(saveDraft(draft, false)).rejects.toThrow('contrast-warning')
    expect(vi.mocked(call)).not.toHaveBeenCalled()
    await saveDraft(draft, true)
    expect(saved().contrastWarning).toBe(true)
  })

  it('never saves errors, even when accepted, nor a blank name', async () => {
    const broken = createDraft(dracula)
    broken.tokens['--card'] = 'nope'
    await expect(saveDraft(broken, true)).rejects.toThrow('errors')
    const unnamed = createDraft(dracula)
    unnamed.name = '  '
    await expect(saveDraft(unnamed, true)).rejects.toThrow('errors')
    const blocked = createDraft(dracula)
    blocked.tokens['--foreground'] = blocked.tokens['--background']
    await expect(saveDraft(blocked, true)).rejects.toThrow('errors')
    expect(vi.mocked(call)).not.toHaveBeenCalled()
  })
})
