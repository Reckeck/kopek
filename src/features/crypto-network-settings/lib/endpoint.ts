import { i18n } from '@/shared/config/i18n'
import type { FieldError } from '@/shared/lib/form'

/**
 * The address rules of `usecases/cryptotrack/network.rs`, checked here too so the message stands under the field on
 * save (rule 13). Rust checks again. Only `https`; the one exception is `http` to localhost for the user's own
 * node. An empty field means the preset.
 */
export type EndpointField = 'rpc' | 'blockscout' | 'explorer'

const message = (key: string) => i18n.global.t(`cryptoTrack.network.err.${key}`)

const isOwnNode = (host: string) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]'

export function validateEndpoint(kind: EndpointField, raw: string): FieldError {
  const text = raw.trim()
  if (!text) return null
  if (/[\s\\]/.test(text)) return message('whitespace')
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return message('invalid')
  }
  const ownNode = kind !== 'explorer' && url.protocol === 'http:' && isOwnNode(url.hostname)
  if (url.protocol !== 'https:' && !ownNode) return message(kind === 'explorer' ? 'scheme' : 'schemeLocal')
  if (url.username || url.password) return message('credentials')
  if (url.hash) return message('fragment')
  if (kind !== 'rpc' && url.search) return message('query')
  if (kind === 'explorer' && !url.hostname.includes('.')) return message('host')
  return null
}
