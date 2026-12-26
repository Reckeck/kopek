<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { QuickFormState } from '../../lib/quick-form'
import { AccountRefPicker } from '../account-ref-picker'

/**
 * The account plate of an expense or an income: an expense is paid from a source (no crypto wallet, no property account),
 * an income may name a deposit by its date; the balance is shown in the currency the amount is written in (`balanceIn`).
 */
const props = defineProps<{ form: QuickFormState; invalid?: boolean; balanceIn?: string }>()
const model = defineModel<string>({ default: '' })
const { t } = useI18n()
</script>

<template>
  <AccountRefPicker
    id="quick-store"
    v-model="model"
    variant="plate"
    :placeholder="t(props.form.kind === 'topup' ? 'quickAdd.toWhich' : 'quickAdd.fromWhich')"
    :invalid="props.invalid"
    :topup-on="props.form.kind === 'topup' ? props.form.timestamp : undefined"
    :source="props.form.kind === 'payment'"
    :balance-in="props.balanceIn"
  />
</template>
