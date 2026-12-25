/**
 * How the tree groups the top-level fields of `VaultDoc`. A recommendation, not a contract: the test requires every
 * field to sit in exactly one group, so a new field fails it until it is placed here.
 */
export interface VaultGroup {
  id: string
  collections: string[]
}

export const VAULT_GROUPS: VaultGroup[] = [
  { id: 'vault', collections: ['version', 'id', 'created_at', 'settings'] },
  {
    id: 'money',
    collections: [
      'stores',
      'holdings',
      'transactions',
      'categories',
      'categorization_rules',
      'tx_properties',
      'valuations',
      'manual_prices',
      'operation_templates',
      'expected',
      'products',
      'enrichments',
    ],
  },
  {
    id: 'planning',
    collections: [
      'budgets',
      'goals',
      'envelopes',
      'reminders',
      'calc_scenarios',
      'emergency_fund',
      'health_last',
      'asset_classes',
      'asset_class_of',
      'inflation_points',
      'key_rates',
      'price_alerts',
    ],
  },
  { id: 'household', collections: ['utility_items', 'meter_readings', 'shared_events', 'contacts', 'debt_terms'] },
  {
    id: 'documents',
    collections: [
      'documents',
      'document_templates',
      'document_settings',
      'attachments',
      'attachment_keys',
      'taxes',
      'tax_exports',
    ],
  },
  {
    id: 'crypto',
    collections: [
      'crypto_accounts',
      'crypto_events',
      'crypto_overrides',
      'crypto_tokens',
      'crypto_positions',
      'crypto_snapshots',
      'crypto_cursors',
      'crypto_prices',
      'crypto_wiped_at',
      'crypto_exchange_keys',
      'crypto_networks',
    ],
  },
  {
    id: 'market',
    collections: [
      'price_cache',
      'fx_cache',
      'data_sources',
      'asset_price_sources',
      'deposit_rate_sources',
      'exchanges',
      'pending_imports',
      'import_runs',
      'discarded_imports',
    ],
  },
  {
    id: 'automations',
    collections: [
      'workflows',
      'workflow_runs',
      'workflow_vars',
      'workflow_queue',
      'workflow_state',
      'workflow_waits',
      'notification_log',
    ],
  },
  { id: 'sync', collections: ['sync', 'agent_changes', 'agent_calls'] },
  { id: 'agents', collections: ['agents', 'agent_access'] },
]

/** The group of fields no group names: must stay empty (the test), shown so that nothing is ever hidden. */
export const OTHER_GROUP = 'other'

const GROUP_OF = new Map(VAULT_GROUPS.flatMap((group) => group.collections.map((name) => [name, group.id] as const)))

export const groupOf = (collection: string): string => GROUP_OF.get(collection) ?? OTHER_GROUP

export interface GroupedCollections {
  id: string
  collections: DevCollection[]
}

/** The overview's collections by group, in the table's order; empty groups are left out. */
export function groupCollections(collections: DevCollection[]): GroupedCollections[] {
  const byName = new Map(collections.map((collection) => [collection.name, collection]))
  const groups = VAULT_GROUPS.map((group) => ({
    id: group.id,
    collections: group.collections.flatMap((name) => byName.get(name) ?? []),
  }))
  const other = collections.filter((collection) => groupOf(collection.name) === OTHER_GROUP)
  return [...groups, { id: OTHER_GROUP, collections: other }].filter((group) => group.collections.length > 0)
}
