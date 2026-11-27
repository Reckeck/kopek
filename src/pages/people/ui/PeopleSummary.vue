<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { cn } from '@/shared/lib/utils'
import { Skeleton } from '@/shared/ui/skeleton'

import { debtTone } from '../lib/people-balances'
import { LIST_ROW_TONE_CLASS } from '@/shared/ui/list-row'

/**
 * The debts over everyone in one line (owner 27.11, Q34 — instead of the boards' two full-colour tiles): «Вам должны ·
 * Вы должны · Итого» on a neutral card, only the amounts coloured. The debts' details sit lower on
 * the same page since Q33.
 */
const props = defineProps<{ owedToMe: number; iOwe: number; currency: string; loading?: boolean }>()
const { t } = useI18n()

const net = computed(() => props.owedToMe - props.iOwe)
const FIGURES = computed(() => [
  { key: 'owedToMe', label: t('peopleScreen.owedToMe'), amount: props.owedToMe, tone: LIST_ROW_TONE_CLASS.positive, signed: false },
  { key: 'iOwe', label: t('peopleScreen.iOwe'), amount: props.iOwe, tone: LIST_ROW_TONE_CLASS.negative, signed: false },
  { key: 'net', label: t('peopleScreen.net'), amount: net.value, tone: LIST_ROW_TONE_CLASS[debtTone(net.value)], signed: true },
])
</script>

<template>
  <div class="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3" data-tour="people-totals" data-people-summary>
    <dl class="grid min-w-0 flex-1 grid-cols-3 gap-3 md:flex md:gap-8">
      <div v-for="figure in FIGURES" :key="figure.key" class="grid min-w-0 gap-0.5" :data-people-total="figure.key">
        <dt class="truncate text-xs text-muted-foreground">{{ figure.label }}</dt>
        <dd :class="cn('truncate text-base font-semibold tabular-nums', figure.tone)">
          <Skeleton v-if="props.loading" class="my-0.5 h-5 w-20" />
          <Money v-else :amount="figure.amount" :currency="props.currency" :decimals="0" :signed="figure.signed && figure.amount !== 0" />
        </dd>
      </div>
    </dl>
  </div>
</template>
