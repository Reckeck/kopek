<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDownLeft } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { incomeAskOf, useConfirmIncome, useDeclineIncome, useUsualRows } from '../model/use-income-confirm'
import OtherAmountSheet from './OtherAmountSheet.vue'
import UsualRows from './UsualRows.vue'

/**
 * «Пришла зарплата?» in «Нужно сделать» (board Home — salary day, BQ10): a regular income whose rule asks, with its
 * expected amount; «Да, разложить как обычно» books and distributes it, «Нет» books nothing, «Пришла другая сумма»
 * asks the real amount first. Under the card, what «как обычно» means.
 */
const props = defineProps<{ todo: TodayTodo }>()
const { t } = useI18n()
const ask = computed(() => incomeAskOf(props.todo))
const usual = useUsualRows(ask)
const confirm = useConfirmIncome()
const decline = useDeclineIncome()
const other = ref(false)
const busy = computed(() => confirm.isPending.value || decline.isPending.value)
</script>

<template>
  <div v-if="ask" class="grid gap-2 px-4 py-3" data-income-ask :data-income-ask-run="ask.runId" data-tour="home-income-ask">
    <div class="grid gap-3 rounded-xl border border-border p-3">
      <div class="flex items-center gap-3">
        <IconBadge :icon="ArrowDownLeft" size="md" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="font-medium">{{ t('incomeConfirm.title', { name: ask.name }) }}</span>
          <span v-if="props.todo.date" class="text-sm text-muted-foreground">{{ t('incomeConfirm.expected', { date: formatDayMonth(props.todo.date) }) }}</span>
        </span>
        <Money :amount="ask.amount" :currency="ask.currency" :decimals="0" class="shrink-0 font-medium text-success" />
      </div>
      <div class="flex gap-2 border-t border-border pt-3" data-button-row>
        <Button
          class="h-10 min-w-0 flex-1"
          :disabled="busy"
          data-income-ask-yes
          @click="confirm.mutate({ ask, amount: ask.amount })"
        >
          {{ t('incomeConfirm.yes') }}
        </Button>
        <Button variant="outline" class="h-10 px-4" :disabled="busy" data-income-ask-no @click="decline.mutate(ask)">
          {{ t('incomeConfirm.no') }}
        </Button>
      </div>
    </div>
    <UsualRows :preview="usual.data.value" :currency="ask.currency" />
    <Button variant="link" size="sm" class="justify-self-start px-0" data-income-ask-other @click="other = true">
      {{ t('incomeConfirm.other') }}
    </Button>
    <OtherAmountSheet v-model:open="other" :ask="ask" />
  </div>
</template>
