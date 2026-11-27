<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { cn } from '@/shared/lib/utils'
import { Skeleton } from '@/shared/ui/skeleton'

import { debtTone } from '../lib/people-balances'
import { LIST_ROW_TONE_CLASS } from '@/shared/ui/list-row'

/**
 * The debts over everyone in one line (owner 27.11, Q34 — instead of the boards' two full-colour tiles): «Вам должны ·
 * Вы должны · Итого» on a neutral card, only the amounts coloured. `linked`: the line opens «Долги» (board 858694).
 */
const props = defineProps<{ owedToMe: number; iOwe: number; currency: string; loading?: boolean; linked?: boolean }>()
const { t } = useI18n()

const net = computed(() => props.owedToMe - props.iOwe)
const FIGURES = computed(() => [
  { key: 'owedToMe', label: t('peopleScreen.owedToMe'), amount: props.owedToMe, tone: LIST_ROW_TONE_CLASS.positive, signed: false },
  { key: 'iOwe', label: t('peopleScreen.iOwe'), amount: props.iOwe, tone: LIST_ROW_TONE_CLASS.negative, signed: false },
  { key: 'net', label: t('peopleScreen.net'), amount: net.value, tone: LIST_ROW_TONE_CLASS[debtTone(net.value)], signed: true },
])
</script>

<template>
  <component
    :is="props.linked ? RouterLink : 'div'"
    :to="props.linked ? { name: 'people-debts' } : undefined"
    :class="
      cn(
        'flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3',
        props.linked && 'hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
      )
    "
    data-tour="people-totals"
    data-people-summary
  >
    <dl class="grid min-w-0 flex-1 grid-cols-3 gap-3 md:flex md:gap-8">
      <div v-for="figure in FIGURES" :key="figure.key" class="grid min-w-0 gap-0.5" :data-people-total="figure.key">
        <dt class="truncate text-xs text-muted-foreground">{{ figure.label }}</dt>
        <dd :class="cn('truncate text-base font-semibold tabular-nums', figure.tone)">
          <Skeleton v-if="props.loading" class="my-0.5 h-5 w-20" />
          <Money v-else :amount="figure.amount" :currency="props.currency" :decimals="0" :signed="figure.signed && figure.amount !== 0" />
        </dd>
      </div>
    </dl>
    <span v-if="props.linked" class="inline-flex shrink-0 items-center gap-0.5 text-sm text-muted-foreground" data-people-debts-link>
      <span class="max-md:sr-only">{{ t('peopleScreen.debtsLink') }}</span>
      <ChevronRight class="size-4" />
    </span>
  </component>
</template>
