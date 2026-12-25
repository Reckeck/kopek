import { call } from '@/shared/api/ipc'

/** The three read commands of the developer vault browser (debug backends only). */
export const devVaultApi = {
  overview: () => call<DevVaultOverview>('dev_vault_overview'),
  records: (input: DevRecordsInput) => call<DevRecordsPage>('dev_vault_records', { input }),
  /** A `JsonValue`; typed `unknown` here because the query types cannot carry a recursive type. */
  record: (collection: string, index: number) =>
    call<unknown>('dev_vault_record', { input: { collection, index } satisfies DevRecordInput }),
}

/** Prefix of every query key of the page: `Refresh` invalidates it. */
export const DEV_VAULT_KEY = 'dev-vault'
