<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import { barParts } from '../lib/tax-board'

/**
 * The summary of «Налоги» (board «Tax board»): the year's tax and contributions, as of when and from what income, and
 * a bar of what is paid, set aside and short.
 */
const props = defineProps<{ board: TaxBoardView; usn: UsnIncomeBoard }>()
const { t } = useI18n()
const parts = computed(() => barParts(props.board.reserve, Number(props.usn.total)))
const reserve = computed(() => props.board.reserve)
</script>

<template>
  <Card flush class="grid gap-1 rounded-xl p-5" data-tax-hero>
    <p class="text-sm text-muted-foreground">{{ t('taxBoard.heroTitle', { year: board.year }) }}</p>
    <p class="figure"><Money :amount="usn.total" currency="rub" :decimals="0" /></p>
    <p class="text-sm text-muted-foreground">
      {{ t('taxBoard.asOf', { date: formatDayMonth(board.as_of) }) }} · {{ t('taxBoard.income') }}
      <Money :amount="usn.income" currency="rub" :decimals="0" /> · {{ t('taxBoard.regime', { rate: usn.rate }) }}
    </p>
    <div class="mt-3 flex h-2 gap-1" aria-hidden="true" data-tax-bar>
      <span v-if="parts.paid > 0" class="rounded-full bg-foreground" :style="{ width: `${parts.paid}%` }" />
      <span v-if="parts.aside > 0" class="rounded-full bg-success" :style="{ width: `${parts.aside}%` }" />
      <span v-if="parts.short > 0" class="rounded-full bg-destructive" :style="{ width: `${parts.short}%` }" />
    </div>
    <p class="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground tabular-nums">
      <span class="inline-flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-foreground" />{{ t('taxBoard.paid') }} <Money :amount="reserve.paid" currency="rub" :decimals="0" />
      </span>
      <span v-if="reserve.enabled" class="inline-flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-success" />{{ t('taxBoard.aside') }} <Money :amount="reserve.set_aside" currency="rub" :decimals="0" />
      </span>
      <span v-if="Number(reserve.short) > 0" class="inline-flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-destructive" />{{ t('taxBoard.short') }} <Money :amount="reserve.short" currency="rub" :decimals="0" />
      </span>
    </p>
  </Card>
</template>
