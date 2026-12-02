import { i18n } from '@/shared/config/i18n'
import type { FieldError } from '@/shared/lib/form'

export const PAIR_CODE_LENGTH = 6

/** The typed code is six digits; the backend still compares it with the code of the channel. */
export function pairCodeError(value: string): FieldError {
  return new RegExp(`^\\d{${PAIR_CODE_LENGTH}}$`).test(value.trim()) ? null : i18n.global.t('validation.pairCode')
}

/** `482913` -> `482 913`, for reading aloud and typing. */
export function groupPairCode(code: string): string {
  const half = PAIR_CODE_LENGTH / 2
  return `${code.slice(0, half)} ${code.slice(half)}`
}

/** An `<img src>` for the backend's SVG: as an image it cannot run anything, unlike inlined markup. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
