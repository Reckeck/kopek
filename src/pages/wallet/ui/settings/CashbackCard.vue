<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { CashbackRuleDialog } from '@/features/cashback-rule-edit'
import { formatQuantity } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Кэшбэк» of a bank account, exchange or wallet (card-fx D9) (receipt-tax-cashback D6, D12): the rule that proposes the cashback in Quick add and
 * in the operation card. Without a rule the card says what to do first («Добавьте правило»); with one, the rule in a
 * line and its limits, and the row opens the same dialog.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const open = ref(false)

const rule = computed(() => props.store.cashback ?? null)
const symbol = computed(() => props.store.currency ?? '')
const caps = (value: string | undefined) => (value ? `${formatQuantity(value, 2)} ${symbol.value}`.trim() : t('accountSettings.none'))
const delay = computed(() =>
  rule.value?.delay_days ? t('cashbackRule.delayDays', { days: rule.value.delay_days }) : t('cashbackRule.notAwaited'),
)
</script>

<template>
  <SettingsCard :title="t('cashbackRule.card')" data-account-cashback data-tour="cashback-rule">
    <div v-if="!rule" class="grid gap-3 py-3" data-cashback-empty>
      <p class="text-sm text-muted-foreground">{{ t('cashbackRule.empty') }}</p>
      <Button variant="outline" class="justify-self-start" data-cashback-add @click="open = true">{{ t('cashbackRule.add') }}</Button>
    </div>
    <template v-else>
      <SettingsRow :label="t('cashbackRule.percent')" :value="`${rule.percent} %`" data-cashback-percent @click="open = true" />
      <SettingsRow :label="t('cashbackRule.perOperationCap')" :value="caps(rule.per_operation_cap)" @click="open = true" />
      <SettingsRow :label="t('cashbackRule.perMonthCap')" :value="caps(rule.per_month_cap)" @click="open = true" />
      <SettingsRow :label="t('cashbackRule.delay')" :value="delay" @click="open = true" />
    </template>
    <CashbackRuleDialog v-model:open="open" :store="props.store" />
  </SettingsCard>
</template>
