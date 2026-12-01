<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { AssetInput } from '@/entities/asset'
import { useFormValidation, positiveAmount } from '@/shared/lib/form'
import { AmountInput } from '@/shared/ui/amount-input'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { useCashbackActions } from '../model/use-cashback-actions'

/**
 * «Пришло» of an awaited cashback: what really arrived, which may differ from what was expected, even in another asset
 * (a USDT cashback on a baht card). It books category `cashback` linked to the purchase (`settle_expected`).
 */
const props = defineProps<{ item: ExpectedView }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const actions = useCashbackActions()

const amount = ref('')
const asset = ref<AssetRef | null>(null)
watch(
  open,
  (now) => {
    if (!now) return
    amount.value = props.item.amount
    asset.value = props.item.asset
  },
  { immediate: true },
)
const checks = useFormValidation<'amount' | 'asset'>(
  () => ({ amount: positiveAmount(amount.value), asset: asset.value ? null : t('cashbackLine.assetRequired') }),
  { resetOn: open },
)

function submit() {
  if (!asset.value) return
  actions.arrive.mutate({ item: props.item, amount: amount.value.trim(), asset: asset.value }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="cashback-arrived"
    form-id="cashback-arrived"
    size="sm"
    :title="t('cashbackActions.arrivedTitle')"
    :pending="actions.arrive.isPending.value"
    :submit-label="t('cashbackActions.arrivedSubmit')"
    @submit="checks.submit(submit, $event)"
  >
    <div class="grid gap-4" data-cashback-arrived>
      <p class="text-sm text-muted-foreground">{{ t('cashbackActions.arrivedHint') }}</p>
      <FormField for="cashback-arrived-amount" :label="t('cashbackLine.amount')" required :error="checks.error('amount')">
        <AmountInput id="cashback-arrived-amount" v-model="amount" :calculator="false" :aria-invalid="Boolean(checks.error('amount')) || undefined" />
      </FormField>
      <AssetInput v-model="asset" :label="t('cashbackLine.asset')" :error="checks.error('asset') ?? undefined" />
    </div>
  </FormDialog>
</template>
