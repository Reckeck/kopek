import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'
import { invalidateVaultData } from '@/shared/lib/vault-data'

import { type BankChoice, newBankInput } from '../lib/deposit-place'

/** The bank of the form: the picked one, or the new one made now (`made` — to take back when the rest fails). */
async function bankOf(choice: BankChoice, currency: string): Promise<{ id: string; made: boolean }> {
  if (!choice.fresh) return { id: choice.bankId, made: false }
  const bank = await call<Store>('create_store', { input: newBankInput(choice.name, currency) })
  return { id: bank.id, made: true }
}

/** Run `work` under the form's bank; a bank made for it does not outlive a refusal. */
async function underBank<Made>(choice: BankChoice, currency: string, work: (bankId: string) => Promise<Made>) {
  const bank = await bankOf(choice, currency)
  try {
    return { made: await work(bank.id), bank }
  } catch (error) {
    if (bank.made) await call<null>('delete_store', { id: bank.id }).catch(() => null)
    throw error
  }
}

export interface NewDepositRequest {
  bank: BankChoice
  currency: string
  /** The deposit's `create_store` input under the bank. */
  input: (bankId: string) => CreateStoreInput
  terms: DepositTerms | null
}

/**
 * «Создать» of «Вклад или накопительный» (owner 07.12): a real sub-account under the bank with its type and terms, so
 * it has «Проценты» and «Условия» from the first minute. «Отменить» archives it (the opening operation keeps it from
 * being deleted), with the bank when that was made for it.
 */
export function useDepositCreate(onCreated: (store: Store) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ bank, currency, input, terms }: NewDepositRequest) =>
      underBank(bank, currency, async (bankId) => {
        const store = await call<Store>('create_store', { input: input(bankId) })
        return terms ? call<Store>('set_deposit_terms', { input: { store_id: store.id, terms } }) : store
      }),
    onSuccess: async ({ made }) => {
      void invalidateVaultData(queryClient)
      await queryClient.refetchQueries({ queryKey: STORE_TREE_QUERY_KEY })
      onCreated(made)
    },
    meta: {
      success: (data) => t('newAccount.created', { name: (data as { made: Store }).made.name }),
      error: 'newAccount.failed',
      undo: async (data) => {
        const { made, bank } = data as { made: Store; bank: { id: string; made: boolean } }
        await call<null>('archive_store', { id: bank.made ? bank.id : made.id, archived: true })
        void invalidateVaultData(queryClient)
      },
    },
  })
}

export interface AttachRequest {
  storeId: string
  bank: BankChoice
  currency: string
  subType: SubType
  terms: DepositTerms | null
}

/**
 * «Перенести в банк» (owner 07.12): a «вклад» kept as an account of its own goes under a bank with its type; the
 * operations and the balance stay. «Отменить» puts it back and drops a bank made for it.
 */
export function useAttachToBank(onDone: (store: Store) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ storeId, bank, currency, subType, terms }: AttachRequest) =>
      underBank(bank, currency, (bankId) =>
        call<AttachedToBank>('attach_store_to_bank', {
          input: { store_id: storeId, bank_id: bankId, sub_type: subType, terms },
        }),
      ),
    onSuccess: ({ made }) => {
      void invalidateVaultData(queryClient)
      onDone(made.store)
    },
    meta: {
      success: (data) => t('attachToBank.done', { name: (data as { made: AttachedToBank }).made.store.name }),
      error: 'attachToBank.failed',
      undo: async (data) => {
        const { made, bank } = data as { made: AttachedToBank; bank: { id: string; made: boolean } }
        await call<null>('undo_store_change', { input: { token: made.undo_token } })
        if (bank.made) await call<null>('delete_store', { id: bank.id }).catch(() => null)
        void invalidateVaultData(queryClient)
      },
    },
  })
}
