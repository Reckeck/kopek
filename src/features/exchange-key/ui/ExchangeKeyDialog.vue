<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { parseError } from '@/shared/api/ipc'
import { required, useFormValidation } from '@/shared/lib/form'
import { notify } from '@/shared/lib/notify'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { useExchangeConnect } from '../model/use-exchange-connect'

/**
 * «Подключить Bybit»: the API key and its secret. Saving asks Bybit about the key's rights, so a key that can trade or
 * withdraw is refused right under the key field with both values kept. The secret stays on this device.
 */
const props = defineProps<{ storeId: string }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const connect = useExchangeConnect(computed(() => props.storeId))
const apiKey = ref('')
const apiSecret = ref('')
/** Bybit's refusal of the key itself, shown under the key field until it is edited. */
const refusal = ref<string | null>(null)

watch(open, (now) => {
  if (!now) return
  apiKey.value = ''
  apiSecret.value = ''
  refusal.value = null
})
watch(apiKey, () => {
  refusal.value = null
})

const form = useFormValidation(
  () => ({ apiKey: required(apiKey.value), apiSecret: required(apiSecret.value) }),
  { resetOn: open },
)

function save() {
  connect.mutate(
    { apiKey: apiKey.value.trim(), apiSecret: apiSecret.value.trim() },
    {
      onSuccess: () => (open.value = false),
      onError: (err) => {
        const { code } = parseError(err)
        if (code === 'EXCHANGE_KEY_NOT_READ_ONLY' || code === 'EXCHANGE_KEY_REJECTED') refusal.value = t(`errors.${code}`)
        else notify.error(err, 'wallet.bybit.keySaveFailed')
      },
    },
  )
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="exchange-key"
    form-id="exchange-key"
    size="sm"
    :title="t('exchangeKey.dialog.title')"
    :description="t('exchangeKey.dialog.hint')"
    :submit-label="t('exchangeKey.dialog.submit')"
    :pending="connect.isPending.value"
    @submit="form.submit(save, $event)"
  >
    <FormField
      for="exchange-key-api"
      :label="t('wallet.bybit.apiKey')"
      required
      :error="form.error('apiKey') ?? refusal ?? undefined"
    >
      <Input
        id="exchange-key-api"
        v-model="apiKey"
        autocomplete="off"
        spellcheck="false"
        :placeholder="t('exchangeKey.dialog.keyPlaceholder')"
      />
    </FormField>
    <FormField
      for="exchange-key-secret"
      :label="t('wallet.bybit.apiSecret')"
      required
      :error="form.error('apiSecret')"
      :hint="t('exchangeKey.dialog.secretHint')"
    >
      <Input
        id="exchange-key-secret"
        v-model="apiSecret"
        type="password"
        autocomplete="new-password"
        spellcheck="false"
        :placeholder="t('exchangeKey.dialog.secretPlaceholder')"
      />
    </FormField>
  </FormDialog>
</template>
