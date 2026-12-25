/**
 * The developer vault browser on the mock: the three `dev_vault_*` commands over `mockVaultDoc()`, with the mask the
 * backend applies (`crates/usecases/src/service/vault_browser/mask.rs`). The lists come from
 * `dev-vault-registry.json`, which a Rust test keeps equal to the registry.
 */
import { resolve } from './core'
import type { MockCommands } from './core'
import registry from './dev-vault-registry.json'
import { mockVaultDoc } from './vault-data'

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

const MASK = registry.mask
const SECRET_FIELDS: Record<string, string[]> = registry.secret_fields
const SNAPSHOT_FIELDS = ['value', 'before', 'after']
const LABEL_FIELDS = ['name', 'title', 'label', 'symbol', 'description', 'id']
const PATH = '/home/dev/.local/share/dev.kopek.desktop/mock.wallet'

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function credentialLike(key: string): boolean {
  const lower = key.toLowerCase()
  if (registry.plain_keys.includes(lower) || lower.startsWith('crypto_tokens:')) return false
  return registry.credential_words.some((word) => lower.includes(word))
}

function credentialUrl(text: string): boolean {
  const at = text.indexOf('://')
  if (at < 0) return false
  const rest = text.slice(at + 3)
  if (rest.split(/[/?#]/)[0].includes('@')) return true
  const query = rest.split('?')[1] ?? ''
  return query.split(/[&#]/).some((pair) => {
    const name = pair.split('=')[0]
    return pair.includes('=') && (credentialLike(name) || name.toLowerCase() === 'key')
  })
}

function maskAll(value: Json): Json {
  if (value === null) return null
  if (Array.isArray(value)) return value.map(maskAll)
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskAll(item)]))
  return MASK
}

function walk(collection: string, value: Json, top: boolean): Json {
  if (Array.isArray(value)) return value.map((item) => walk(collection, item, false))
  if (isObject(value)) {
    const embedding = registry.embedding.includes(collection)
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (credentialLike(key) || (top && SECRET_FIELDS[collection]?.includes(key))) return [key, maskAll(item)]
        // The backend parses a snapshot of a harmless collection; the mock hides every one.
        if (embedding && typeof item === 'string' && SNAPSHOT_FIELDS.includes(key)) return [key, MASK]
        return [key, walk(collection, item, false)]
      }),
    )
  }
  return typeof value === 'string' && credentialUrl(value) ? MASK : value
}

/** One record (or a single) as the backend would send it. */
export function maskDevRecord(collection: string, value: Json): Json {
  return registry.secret_collections.includes(collection) ? maskAll(value) : walk(collection, value, true)
}

/** The mock document plus what the mock never fills, so that the mask has something to hide. */
function devDoc(): Record<string, Json> {
  const doc = mockVaultDoc() as unknown as Record<string, Json>
  return {
    ...doc,
    exchanges: { bybit: [{ store_id: 'bybit', api_key: 'mock-api-key', api_secret: 'mock-api-secret' }] },
    attachment_keys: [{ id: 'attachment-1', key: 'mock-sealing-key' }],
    crypto_exchange_keys: [{ store_id: 'bybit', api_key: 'mock-api-key', api_secret: 'mock-api-secret' }],
    crypto_networks: [{ chain: 'ethereum', rpc: 'https://mock-rpc.example', blockscout_key: 'mock-blockscout-key' }],
    workflow_vars: [{ scope: 'global', name: 'rate', value: 'mock-var-value', updated_at: '2026-12-25T10:00:00Z' }],
  }
}

const itemsOf = (value: Json | undefined): Json[] => (Array.isArray(value) ? value : value === undefined ? [] : [value])

function scalarText(value: Json | undefined): string | undefined {
  if (typeof value === 'string' && value !== '' && value !== MASK) return value
  return typeof value === 'number' ? String(value) : undefined
}

function labelIn(record: Json | undefined): string | undefined {
  if (!isObject(record)) return undefined
  for (const field of LABEL_FIELDS) {
    const text = scalarText(record[field])
    if (text) return text
  }
  return undefined
}

function labelOf(record: Json, index: number): string {
  const direct = labelIn(record) ?? scalarText(record)
  if (direct) return direct.slice(0, 80)
  if (isObject(record) && Object.keys(record).length === 1) {
    const [variant, inner] = Object.entries(record)[0]
    const meta = isObject(inner) && isObject(inner.meta) ? inner.meta : undefined
    const named = labelIn(inner) ?? scalarText(meta?.comment) ?? scalarText(meta?.id)
    return (named ? `${variant} · ${named}` : variant).slice(0, 80)
  }
  return `#${index}`
}

function keyOf(record: Json, index: number): string {
  if (isObject(record)) {
    const inner = Object.keys(record).length === 1 ? Object.values(record)[0] : undefined
    const meta = isObject(inner) && isObject(inner.meta) ? inner.meta : undefined
    return scalarText(record.id) ?? scalarText(record.key) ?? scalarText(meta?.id) ?? String(index)
  }
  return scalarText(record) ?? String(index)
}

function rowOf(collection: string, record: Json, index: number): DevRecordRow {
  const hidden = registry.secret_collections.includes(collection)
  return {
    index,
    key: hidden ? String(index) : keyOf(record, index),
    label: hidden ? `#${index}` : labelOf(record, index),
    masked: hidden,
  }
}

function overview(): DevVaultOverview {
  const doc = devDoc()
  const names = [...registry.fields.filter((name) => name in doc), ...Object.keys(doc)]
  return {
    file: {
      path: PATH,
      size_bytes: 48_211,
      modified_at: '2026-12-25T09:30:00Z',
      header: {
        container_version: 2,
        kdf: 'argon2id',
        kdf_mem_kib: 65_536,
        kdf_iters: 3,
        kdf_par: 1,
        payload_format: 'json',
        plain: false,
        header_len: 55,
      },
      lease: { state: 'unreadable', lease_gen: 0, lease_secs: 0, holder: null, expires_at: null },
      side_files: [
        { name: 'mock.wallet.bak', kind: 'bak', size_bytes: 47_902, modified_at: '2026-12-24T18:00:00Z' },
        { name: 'mock.wallet.lock', kind: 'lock', size_bytes: 0, modified_at: '2026-12-25T09:00:00Z' },
        { name: 'mock.wallet.presync.bak', kind: 'presync', size_bytes: 47_100, modified_at: '2026-12-23T12:00:00Z' },
        { name: 'mock.wallet.secrets', kind: 'secrets', size_bytes: 412, modified_at: '2026-12-20T08:00:00Z' },
      ],
    },
    payload_version: Number(doc.version),
    doc_id: String(doc.id),
    created_at: String(doc.created_at),
    collections: [...new Set(names)].map((name) => {
      const value = doc[name]
      const list = Array.isArray(value)
      return {
        name,
        kind: list ? 'list' : 'single',
        count: list ? value.length : 1,
        approx_bytes: JSON.stringify(value ?? null).length,
        scope: registry.device.includes(name) ? 'device' : registry.derived.includes(name) ? 'derived' : 'synced',
        rule: registry.device.includes(name) ? null : list ? 'records' : 'single',
        masked: registry.secret_collections.includes(name),
      }
    }),
  }
}

function records(input: DevRecordsInput): DevRecordsPage {
  const doc = devDoc()
  if (!(input.collection in doc)) throw { code: 'NOT_FOUND', message: `collection ${input.collection}` }
  const limit = Math.min(input.limit || 200, 1000)
  const offset = input.offset ?? 0
  const query = (input.query ?? '').trim().toLowerCase()
  const rows = itemsOf(doc[input.collection])
    .map((item, index) => ({ index, item: maskDevRecord(input.collection, item) }))
    .filter(({ item }) => !query || JSON.stringify(item).toLowerCase().includes(query))
  return {
    total: rows.length,
    items: rows.slice(offset, offset + limit).map(({ item, index }) => rowOf(input.collection, item, index)),
  }
}

function record(input: DevRecordInput): Json {
  const items = itemsOf(devDoc()[input.collection])
  const item = items[input.index ?? 0]
  if (item === undefined) throw { code: 'NOT_FOUND', message: `${input.collection}[${input.index}]` }
  return maskDevRecord(input.collection, item)
}

export const devVaultCommands: MockCommands = {
  dev_vault_overview: (_call) => resolve(overview()),
  dev_vault_records: ({ args }) => resolve(records(args?.input as DevRecordsInput)),
  dev_vault_record: ({ args }) => resolve(record(args?.input as DevRecordInput)),
}
