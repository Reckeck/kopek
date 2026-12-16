<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BellRing } from 'lucide-vue-next'

import { BankItemText, maskLabel } from '@/entities/bank-op'
import { Money } from '@/entities/currency'
import { formatAsOf } from '@/shared/lib/format'

/**
 * What the bank wrote, over the form that books it: the sum and the card as they were read, or the text itself while no
 * rule reads it. `asks`: the card is new, so the account has to be chosen once.
 */
const props = defineProps<{ entry: BankInboxEntry; asks: boolean }>()
const { t } = useI18n()
const operation = computed(() => props.entry.item.operation)
const head = computed(() =>
  `${[props.entry.bank_name, maskLabel(operation.value?.mask)].filter(Boolean).join(' ')} · ${formatAsOf(props.entry.item.posted_at)}`,
)
</script>

<template>
  <div class="flex items-start gap-3 rounded-md bg-muted px-3 py-2.5" data-quick-bank>
    <BellRing class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    <div class="grid min-w-0 flex-1 gap-0.5">
      <span class="text-xs text-muted-foreground">{{ head }}</span>
      <span v-if="operation" class="text-sm font-medium">
        <Money :amount="operation.amount" :currency="operation.currency" /><template v-if="operation.merchant"> · {{ operation.merchant }}</template>
      </span>
      <BankItemText v-else-if="props.entry.item.text" :text="props.entry.item.text" />
      <span v-if="props.asks" class="text-xs text-foreground" data-quick-bank-asks>{{ t('bankPush.chooseAccount') }}</span>
    </div>
  </div>
</template>
