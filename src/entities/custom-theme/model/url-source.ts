import { call } from '@/shared/api/ipc'
import { THEME_TOKENS, type ThemeToken } from '@/shared/lib/theme/tokens'
import { type ValidationIssue, type ValidationResult, validateTheme } from '@/shared/lib/theme/import/validate'
import type { SaveOptions } from './save-theme'
import { loadCustomThemes } from './theme-source'

/** What `theme_fetch_url` brings back, validated; nothing is stored yet. */
export interface FetchedTheme {
  url: string
  text: string
  fetchedAt: string
  contentTypeWarning: boolean
  validation: ValidationResult
}

export interface UrlImportResult extends FetchedTheme {
  /** Set when the theme was stored; absent on errors or an unaccepted contrast warning. */
  entry?: ThemeEntry
}

export interface TokenChange {
  token: ThemeToken
  before: string
  after: string
}

/** What an on-demand check found; `applyUpdate` needs it back with a confirmation. */
export interface UpdateCheck extends FetchedTheme {
  entry: ThemeEntry
  changedTokens: TokenChange[]
  newWarnings: ValidationIssue[]
  /** Contrast of the new copy: `contrastWarning` and the failing pairs live in `validation`. */
  contrastWarning: boolean
  /** True when the new copy has no errors and can replace the stored one. */
  applicable: boolean
}

function assertHttps(url: string): void {
  if (!/^https:\/\//i.test(url.trim())) throw new Error('only https addresses are allowed')
}

async function fetchTheme(rawUrl: string): Promise<FetchedTheme> {
  const url = rawUrl.trim()
  assertHttps(url)
  const fetched = await call<ThemeFetchResult>('theme_fetch_url', { url })
  return {
    url,
    text: fetched.text,
    fetchedAt: new Date().toISOString(),
    contentTypeWarning: fetched.contentTypeWarning,
    validation: validateTheme(fetched.text, url),
  }
}

function canStore({ validation }: FetchedTheme, options: SaveOptions): boolean {
  if (validation.errors.length > 0 || !validation.theme) return false
  return !validation.contrastWarning || options.acceptWarning === true
}

function storeInput(fetched: FetchedTheme) {
  const theme = fetched.validation.theme
  if (!theme) throw new Error('the theme has errors')
  return {
    text: fetched.text,
    name: theme.name,
    mode: theme.mode,
    source: 'url',
    url: fetched.url,
    fetchedAt: fetched.fetchedAt,
    contrastWarning: fetched.validation.contrastWarning,
  }
}

/** Fetches an `https://` address once, validates it and stores text, url and fetch time when it is clean enough. */
export async function importFromUrl(url: string, options: SaveOptions = {}): Promise<UrlImportResult> {
  const fetched = await fetchTheme(url)
  if (!canStore(fetched, options)) return fetched
  const entry = await call<ThemeEntry>('theme_save', { input: storeInput(fetched) })
  await loadCustomThemes()
  return { ...fetched, entry }
}

async function findUrlEntry(id: string): Promise<ThemeEntry & { url: string }> {
  const entries = await call<ThemeEntry[]>('theme_list')
  const entry = entries.find((candidate) => candidate.id === id)
  if (!entry?.url) throw new Error('this theme has no address to update from')
  return { ...entry, url: entry.url }
}

function changedTokens(before: ValidationResult, after: ValidationResult): TokenChange[] {
  const oldTokens = before.theme?.tokens
  const newTokens = after.theme?.tokens
  if (!oldTokens || !newTokens) return []
  return THEME_TOKENS.filter((token) => oldTokens[token] !== newTokens[token]).map((token) => ({
    token,
    before: oldTokens[token],
    after: newTokens[token],
  }))
}

/** Fetches the stored address on demand (never on startup or a timer) and reports what would change. */
export async function checkUpdate(id: string): Promise<UpdateCheck> {
  const entry = await findUrlEntry(id)
  const [fetched, oldText] = await Promise.all([fetchTheme(entry.url), call<string>('theme_read', { id })])
  const before = validateTheme(oldText, entry.name)
  const known = new Set(before.warnings.map((warning) => warning.message))
  return {
    ...fetched,
    entry,
    changedTokens: changedTokens(before, fetched.validation),
    newWarnings: fetched.validation.warnings.filter((warning) => !known.has(warning.message)),
    contrastWarning: fetched.validation.contrastWarning,
    applicable: fetched.validation.errors.length === 0 && fetched.validation.theme !== undefined,
  }
}

/**
 * Replaces the stored copy by the checked one, only when the user confirmed. The new copy is saved before the
 * old one is deleted, so a failure keeps the old theme; it gets a new id (there is no in-place update command).
 */
export async function applyUpdate(check: UpdateCheck, confirmed: boolean): Promise<ThemeEntry> {
  if (!confirmed) throw new Error('the update was not confirmed')
  if (!check.applicable) throw new Error('the new copy has errors')
  const entry = await call<ThemeEntry>('theme_save', { input: storeInput(check) })
  await call('theme_delete', { id: check.entry.id })
  await loadCustomThemes()
  return entry
}
