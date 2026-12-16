<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, MessageSquareText } from 'lucide-vue-next'

import { BankItemText, bankItemDirection, bankItemTitle, isIncoming, maskLabel } from '@/entities/bank-op'
import { Money } from '@/entities/currency'
import { formatAsOf } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * One notification that waits: what it was, the sum, the account and the time, then «Записать» and «Пропустить».
 * A text no rule reads shows as the bank wrote it.
 */
const props = defineProps<{ entry: BankInboxEntry; account?: string; busy: boolean }>()
const emit = defineEmits<{ book: []; ignore: [] }>()
const { t } = useI18n()
const operation = computed(() => props.entry.item.operation)
const icon = computed(() => {
  if (!operation.value) return MessageSquareText
  if (operation.value.kind.startsWith('transfer')) return ArrowLeftRight
  return isIncoming(operation.value.kind) ? ArrowDownLeft : ArrowUpRight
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
    <div class="grid grid-cols-2 gap-2 md:flex md:flex-row-reverse md:justify-start">
      <Button size="sm" data-bank-book @click="emit('book')">{{ t('bankPush.book') }}</Button>
      <Button size="sm" variant="outline" :disabled="props.busy" data-bank-ignore @click="emit('ignore')">{{ t('bankPush.ignore') }}</Button>
    </div>
  </div>
</template>
