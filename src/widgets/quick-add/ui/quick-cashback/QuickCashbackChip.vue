<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { type CashbackLine, CashbackEditorDialog, emptyLine, hasCashback } from '@/features/cashback-booking'
import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

/**
 * The cashback of a purchase under the amount (receipt-tax-cashback D12): «Кэшбэк 1 USDT · ожидается до 20 дек» from the
 * card's rule; a tap opens the editor (sum, asset, account, «уже пришёл»). The row keeps its height whatever it says, so
 * the form does not jump when the proposal arrives (rule 17).
 */
const props = defineProps<{ line: CashbackLine | null; storeId: string; capped?: boolean; noRate?: boolean }>()
const emit = defineEmits<{ change: [CashbackLine] }>()
const { t } = useI18n()

const open = ref(false)
const draft = ref<CashbackLine>(emptyLine())
const filled = computed(() => hasCashback(props.line))
const state = computed(() => {
  const line = props.line
  if (!hasCashback(line)) return ''
  return line.arrived ? t('cashbackLine.stateArrived') : t('cashbackLine.stateAwaited', { date: formatDate(line.latest) })
})

function edit() {
  draft.value = props.line ? { ...props.line } : emptyLine(props.storeId)
  open.value = true
}
function done() {
  emit('change', { ...draft.value })
  open.value = false
}
</script>

<template>
  <div class="flex min-h-10 items-center" data-quick-cashback data-tour="cashback-chip">
    <Button type="button" variant="outline" size="sm" class="h-auto min-h-10 max-w-full flex-wrap justify-start gap-x-1.5 py-1.5" data-quick-cashback-chip @click="edit">
      <span class="text-muted-foreground">{{ t('cashbackLine.chip') }}</span>
      <template v-if="filled && props.line?.asset">
        <Money :amount="props.line.amount" :currency="props.line.asset.symbol" />
        <span v-if="state" class="text-muted-foreground">· {{ state }}</span>
      </template>
      <span v-else>{{ t('cashbackLine.none') }}</span>
    </Button>
  </div>
  <CashbackEditorDialog v-model:open="open" v-model:line="draft" :no-rate="props.noRate" @done="done" />
</template>
