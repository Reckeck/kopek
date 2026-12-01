import { parseError, type AppError } from '@/shared/api/ipc'
import { formatDate } from '@/shared/lib/format'

/** Minimal shape of vue-i18n's `t` — keeps this helper framework-agnostic. */
type Translate = (key: string, params?: Record<string, unknown>) => string

/** Vault error codes that deserve their own wording instead of the raw message. */
const VAULT_ERROR_KEYS: Record<string, string> = {
  SECRET: 'auth.wrongPassword',
  ALREADY_EXISTS: 'auth.pathTaken',
  UNSUPPORTED: 'auth.unsupported',
  NOT_FOUND: 'auth.missing',
  INCOMPATIBLE_VAULT: 'vault.incompatible',
  VAULT_BUSY: 'auth.vaultBusy',
  IO: 'auth.ioError',
  VAULT_TOO_HEAVY: 'auth.vaultTooHeavy',
  PIN_RETRY_LATER: 'errors.PIN_RETRY_LATER',
  SYNC_CONFLICT: 'vaultLink.conflictTitle',
}

/** The generic backend text of `Error::Unsupported` (pinned by a test in crates/core/src/error.rs); any other UNSUPPORTED text names the build to use. */
const GENERIC_UNSUPPORTED = 'unsupported vault file/version'

/** The vault's own wording for an error, or null when the code has none. */
function vaultText(err: AppError, t: Translate): string | null {
  if (err.code === 'UNSUPPORTED' && err.message !== GENERIC_UNSUPPORTED) return err.message
  const key = VAULT_ERROR_KEYS[err.code]
  if (!key) return null
  const known = t(key)
  return known === key ? null : known
}

/**
 * Reads an `AppError` into a translated message. Here (open, create, unlock, take/merge of the external copy)
 * `SECURITY_DOWNGRADE_REFUSED` means a weaker external copy; elsewhere `errors.*` words it for the security level.
 *
 * Unknown codes fall through to the backend message: the UI must never show a
 * raw `CODE: message` string when the vault is the thing that failed.
 */
export function vaultErrorMessage(err: unknown, t: Translate): string {
  const parsed = parseError(err)
  if (parsed.code === 'SECURITY_DOWNGRADE_REFUSED') return t('vaultLink.downgradeRefused')
  return appErrorMessage(parsed, t)
}

/** Same mapping for an already-parsed error. */
export function appErrorMessage(err: AppError, t: Translate): string {
  return vaultText(err, t) ?? err.message
}

/**
 * Localize any backend error by its code through the `errors.*` namespace,
 * falling back to the raw message when the code has no translation.
 */
/** Codes whose backend text carries the specifics (amounts, names) worth keeping. */
const DETAILED_CODES = new Set(['INSUFFICIENT_FUNDS', 'INVALID_INPUT'])

/** Q99: «the deposit takes top-ups only until 2026-12-29: Подушка» — the day and the deposit's name. */
const TOPUP_CLOSED = /until (\d{4}-\d{2}-\d{2}): (.+)$/

/** A refusal whose text is built from what the backend message names. */
function paramText(err: AppError, t: Translate): string | null {
  if (err.code !== 'DEPOSIT_TOPUP_CLOSED') return null
  const found = TOPUP_CLOSED.exec(err.message)
  if (!found) return null
  return t('errors.DEPOSIT_TOPUP_CLOSED', { date: formatDate(found[1]), name: found[2] })
}

export function codeErrorMessage(err: AppError, t: Translate): string {
  const named = paramText(err, t)
  if (named) return named
  const key = `errors.${err.code}`
  const known = t(key)
  if (known === key) return err.message
  return DETAILED_CODES.has(err.code) ? `${known}: ${err.message}` : known
}

/**
 * The best wording for any failure: the vault's own messages first (wrong
 * password, file busy…), then the `errors.*` text for the code, then the raw message.
 */
export function anyErrorMessage(err: unknown, t: Translate): string {
  const parsed = parseError(err)
  return vaultText(parsed, t) ?? codeErrorMessage(parsed, t)
}
