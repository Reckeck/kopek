// check-ui-ignore raw-color: the colour input needs a `#rrggbb` fallback for a value it cannot read
import { loadCustomThemes, ThemeSaveRefused } from '@/entities/custom-theme'
import { call } from '@/shared/api/ipc'
import { ColorParseError, toHex } from '@/shared/lib/theme/contrast'
import { serializeTheme } from '@/shared/lib/theme/import/serialize'
import { type ValidationResult, validateTheme } from '@/shared/lib/theme/import/validate'
import { THEME_TOKENS, type ThemeToken } from '@/shared/lib/theme/tokens'
import type { Theme, ThemeMode, ThemeTokens } from '@/shared/lib/theme/types'

import pkg from '../../../../package.json'

export type TokenGroupId = 'surfaces' | 'text' | 'status' | 'money' | 'chart' | 'sidebar' | 'radius'

/** CE2: the whitelist in groups; every token is in exactly one group (a test pins it). */
export const TOKEN_GROUPS: ReadonlyArray<{ id: TokenGroupId; tokens: readonly ThemeToken[] }> = [
  {
    id: 'surfaces',
    tokens: [
      '--background',
      '--card',
      '--popover',
      '--primary',
      '--secondary',
      '--muted',
      '--accent',
      '--surface-inverse',
      '--scrim',
      '--border',
      '--border-strong',
      '--input',
      '--ring',
    ],
  },
  {
    id: 'text',
    tokens: [
      '--foreground',
      '--card-foreground',
      '--popover-foreground',
      '--primary-foreground',
      '--secondary-foreground',
      '--muted-foreground',
      '--accent-foreground',
      '--inverse-foreground',
      '--text-tertiary',
    ],
  },
  {
    id: 'status',
    tokens: [
      '--destructive',
      '--destructive-foreground',
      '--success',
      '--success-foreground',
      '--warning',
      '--warning-foreground',
      '--success-soft',
      '--warning-soft',
      '--destructive-soft',
    ],
  },
  { id: 'money', tokens: ['--money-income', '--money-expense', '--money-transfer', '--money-in-transit'] },
  { id: 'chart', tokens: THEME_TOKENS.filter((token) => token.startsWith('--chart-')) },
  { id: 'sidebar', tokens: THEME_TOKENS.filter((token) => token.startsWith('--sidebar')) },
  { id: 'radius', tokens: ['--radius'] },
]

export interface ThemeDraft {
  name: string
  mode: ThemeMode
  tokens: ThemeTokens
  /** The draft was copied from a theme fetched from an address (CE6): saving drops the link. */
  fromUrl: boolean
}

/** CE1: a copy of any theme; the tokens object is never shared with the source. */
export function createDraft(base: Theme, entry?: Pick<ThemeEntry, 'source'>): ThemeDraft {
  return { name: base.name, mode: base.mode, tokens: { ...base.tokens }, fromUrl: entry?.source === 'url' }
}

export const draftText = (draft: ThemeDraft): string => serializeTheme(draft, pkg.version)

/** The one validation: the draft is serialised and validated exactly like an imported file. */
export const validateDraft = (draft: ThemeDraft): ValidationResult => validateTheme(draftText(draft), draft.name)

const FIELD_ERROR = /^(.*) in (--[a-z0-9-]+)$/

/** Per-field problems (CE4), read from the validator's `<problem> in <token>` messages: one home for the rules. */
export function fieldProblems(validation: ValidationResult): Map<ThemeToken, string> {
  const problems = new Map<ThemeToken, string>()
  for (const { message } of validation.errors) {
    const match = FIELD_ERROR.exec(message)
    if (match) problems.set(match[2] as ThemeToken, match[1])
  }
  return problems
}

export const nameProblem = (draft: ThemeDraft): boolean => draft.name.trim() === ''

export function isSavable(draft: ThemeDraft, validation: ValidationResult): boolean {
  return validation.errors.length === 0 && validation.theme !== undefined && !nameProblem(draft)
}

const FALLBACK_SWATCH = '#000000'

/** The `#rrggbb` a colour input can show for any CSS colour of the grammar. */
export function swatchColor(value: string): string {
  try {
    return toHex(value)
  } catch (error) {
    if (error instanceof ColorParseError) return FALLBACK_SWATCH
    throw error
  }
}

const REM_PX = 16
export const RADIUS_MAX_REM = 2

/** The radius in rem for the slider, clamped to 0..2; unreadable text gives 0. */
export function radiusRem(value: string): number {
  const match = /^(\d*\.?\d+)(px|rem)?$/i.exec(value.trim())
  if (!match) return 0
  const amount = Number(match[1])
  const rem = match[2]?.toLowerCase() === 'px' ? amount / REM_PX : amount
  return Math.min(RADIUS_MAX_REM, Math.max(0, rem))
}

/** A contrast ratio as shown to the user, two decimals. */
export const ratioText = (ratio: number): string => ratio.toFixed(2)

export const remText = (rem: number): string => `${Number(rem.toFixed(2))}rem`

/**
 * Stores the draft as a local theme (source `editor`, no URL). Follows the T31 rule: errors never save,
 * a contrast warning saves only when accepted and is then kept as `contrastWarning`.
 */
export async function saveDraft(draft: ThemeDraft, acceptWarning: boolean): Promise<ThemeEntry> {
  const validation = validateDraft(draft)
  if (!isSavable(draft, validation) || !validation.theme) throw new ThemeSaveRefused('errors')
  if (validation.contrastWarning && !acceptWarning) throw new ThemeSaveRefused('contrast-warning')
  const entry = await call<ThemeEntry>('theme_save', {
    input: {
      text: draftText(draft),
      name: draft.name.trim(),
      mode: draft.mode,
      source: 'editor',
      url: null,
      fetchedAt: null,
      contrastWarning: validation.contrastWarning,
    },
  })
  await loadCustomThemes()
  return entry
}
