import { type Ref, computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { CONNECTABLE_NETWORKS, CRYPTO_ACCOUNTS_KEY, networkLabel, useCryptoSyncStatus } from '@/entities/crypto-account'
import { call, parseError } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { looksLikeSecret } from '@/shared/lib/crypto-secret'
import { localDay } from '@/shared/lib/datetime'
import { type FieldError, required, useFormValidation } from '@/shared/lib/form'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

import { defaultWalletName, isEvmAddress, isStartDate } from '../lib/address'

/**
 * «Подключить адрес»: the network, the public address, a name and the day the history counts from. Without the
 * one-time consent the same button also gives it. **There is no field for a seed phrase or a private key**: every
 * change of the address goes through `looksLikeSecret`, a string that looks like one is dropped on the spot, never
 * kept in the form state, never sent, never written to a log, and the input is rebuilt so the DOM forgets it too.
 */
export function useCryptoAddressConnect(open: Ref<boolean>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const sync = useCryptoSyncStatus()
  const needsConsent = computed(() => sync.data.value?.consent !== true)

  const chain = ref<Chain>('ethereum')
  const address = ref('')
  const typedName = ref<string | null>(null)
  const wholeHistory = ref(false)
  const startDate = ref('')
  const refused = ref(false)
  const addressKey = ref(0)
  const serverError = ref<{ field: 'address' | 'name' | 'other'; message: string } | null>(null)

  const tree = useStoreTree(open)
  const takenNames = computed(() => (tree.data.value ?? []).map((node) => node.store.name))
  const name = computed({
    get: () => typedName.value ?? defaultWalletName(networkLabel(chain.value), address.value, takenNames.value),
    set: (value: string) => {
      typedName.value = value
    },
  })

  watch(open, (value) => {
    if (!value) return
    chain.value = 'ethereum'
    address.value = ''
    typedName.value = null
    wholeHistory.value = false
    startDate.value = `${new Date().getFullYear()}-01-01`
    refused.value = false
    serverError.value = null
  })

  /** The only way text enters the address: through the guard. */
  function setAddress(value: string) {
    serverError.value = null
    if (looksLikeSecret(value)) {
      address.value = ''
      refused.value = true
      addressKey.value += 1
      void nextTick(() => document.getElementById('crypto-address')?.focus())
      return
    }
    refused.value = false
    address.value = value
  }

  const addressRule = (): FieldError => {
    if (refused.value) return t('cryptoTrack.connect.refused')
    const empty = required(address.value)
    if (empty) return empty
    return isEvmAddress(address.value) ? null : t('cryptoTrack.connect.addressInvalid')
  }
  const startRule = (): FieldError => {
    if (wholeHistory.value) return null
    const empty = required(startDate.value)
    if (empty) return empty
    return isStartDate(startDate.value) && startDate.value <= localDay() ? null : t('cryptoTrack.connect.startInvalid')
  }
  const form = useFormValidation(() => ({ address: addressRule(), name: required(name.value), start: startRule() }), {
    resetOn: open,
  })

  const connect = useMutation({
    mutationFn: async () => {
      if (needsConsent.value) await call<null>('crypto_set_tracking_consent', { consent: true })
      return call<ConnectAddressResult>('crypto_connect_address', {
        input: {
          chain: chain.value,
          address: address.value.trim(),
          name: name.value.trim(),
          start_date: wholeHistory.value ? undefined : startDate.value,
        } satisfies ConnectAddressInput,
      })
    },
    onSuccess: () => {
      for (const queryKey of [CRYPTO_ACCOUNTS_KEY, ...LEDGER_KEYS, ...PLANNING_KEYS]) {
        void queryClient.invalidateQueries({ queryKey })
      }
      // Start reading at once; a device that does not run the tracking just answers no.
      void call('crypto_sync_now').catch(() => undefined)
      open.value = false
    },
    onError: (error) => {
      const parsed = parseError(error)
      if (parsed.code === 'ALREADY_EXISTS') {
        serverError.value = { field: 'address', message: t('cryptoTrack.connect.alreadyFollowed') }
      } else if (parsed.code === 'STORE_NAME_TAKEN') {
        serverError.value = { field: 'name', message: t('cryptoTrack.connect.nameTaken') }
      } else serverError.value = { field: 'other', message: parsed.message }
    },
    meta: { success: 'cryptoTrack.connect.connected', silent: 'the refusal is shown next to its field in the dialog' },
  })

  const errorOf = (field: 'address' | 'name') =>
    serverError.value?.field === field ? serverError.value.message : form.error(field)

  return {
    chain,
    address,
    name,
    wholeHistory,
    startDate,
    refused,
    addressKey,
    serverError,
    form,
    connect,
    needsConsent,
    options: CONNECTABLE_NETWORKS.map((entry) => ({ value: entry.chain, label: entry.label })),
    setAddress,
    errorOf,
    submit: (event?: Event) => form.submit(() => connect.mutate(), event),
  }
}
