<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, MessageSquareText } from 'lucide-vue-next'

import { BankItemText, bankItemDirection, bankItemTitle, isIncoming, maskLabel } from '@/entities/bank-op'
import { Money } from '@/entities/currency'
import { useTxTitle } from '@/entities/transaction'
import { formatAsOf } from '@/shared/lib/format'
import { txMeta } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * One notification that waits: what it was, the sum, the account and the time, then «Записать» and «Пропустить».
 * When the vault has an operation that looks the same, «Связать» comes first, so the purchase is not counted twice.
 * A text no rule reads shows as the bank wrote it, with «Разметить» to make the rule.
 */
const props = defineProps<{ entry: BankInboxEntry; account?: string; busy: boolean }>()
const emit = defineEmits<{ book: []; link: []; mark: []; ignore: [] }>()
const title = useTxTitle()
const { t } = useI18n()
const operation = computed(() => props.entry.item.operation)
const icon = computed(() => {
  if (!operation.value) return MessageSquareText
  if (operation.value.kind.startsWith('transfer')) return ArrowLeftRight
  return isIncoming(operation.value.kind) ? ArrowDownLeft : ArrowUpRight
})
const recorded = computed(() => {
  const tx = props.entry.recorded
  return tx && t('bankPush.recorded', { name: title(tx).text, when: formatAsOf(txMeta(tx).timestamp) })
})
const line = computed(() => {
  const account = props.account ?? [props.entry.bank_name, maskLabel(operation.value?.mask)].filter(Boolean).join(' ')
  return `${account} · ${formatAsOf(props.entry.item.posted_at)}`
})
</script>

<template>
  <div class="grid gap-3 px-4 py-3" :data-bank-item="props.entry.item.id">
    <div class="flex items-start gap-3">
      <IconBadge :icon="icon" size="md" />
      <div class="grid min-w-0 flex-1 gap-0.5">
        <p class="truncate text-base font-medium" data-bank-title>{{ bankItemTitle(props.entry, t) }}</p>
        <BankItemText v-if="!operation && props.entry.item.text" :text="props.entry.item.text" />
        <p class="truncate text-sm text-muted-foreground">{{ line }}</p>
        <p v-if="recorded" class="text-sm text-warning" data-bank-recorded>{{ recorded }}</p>
      </div>
      <Money
        v-if="operation"
        class="shrink-0 text-base font-medium"
        :amount="operation.amount"
        :currency="operation.currency"
        :flow="bankItemDirection(operation.kind)"
        data-bank-amount
      />
    </div>
    <div class="grid gap-2 md:flex md:flex-row-reverse md:justify-start" :class="recorded || !operation ? 'grid-cols-3' : 'grid-cols-2'">
      <Button v-if="recorded" size="sm" :disabled="props.busy" data-bank-link @click="emit('link')">{{ t('bankPush.link') }}</Button>
      <Button size="sm" :variant="recorded ? 'outline' : 'default'" data-bank-book @click="emit('book')">{{ t('bankPush.book') }}</Button>
      <Button v-if="!operation && props.entry.item.text" size="sm" variant="outline" data-bank-teach @click="emit('mark')">{{ t('bankRule.mark') }}</Button>
      <Button size="sm" variant="outline" :disabled="props.busy" data-bank-ignore @click="emit('ignore')">{{ t('bankPush.ignore') }}</Button>
    </div>
  </div>
</template>
