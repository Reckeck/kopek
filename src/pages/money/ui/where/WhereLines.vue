<script setup lang="ts">
// money: plain — the card's title names the income as text
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatMoney } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'
import { Interactive } from '@/shared/ui/interactive'

import { whereLineTo } from '../../lib/where-links'
import type { WhereScreen } from '../../model/use-where-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Куда делись 150 000 ₽» (board 450765): spent within the limits, moved to own wallets, invested (only when there was
 * some), lent, lost on exchanges and what stayed on the accounts, which together make the month's income.
 * On the Budget page (Q36) the card is its «Куда ушло» section and `to` leads on to the whole screen.
 */
const props = defineProps<{ screen: WhereScreen; to?: RouteLocationRaw }>()
const { t } = useI18n()

const view = computed(() => props.screen.view.value)
const title = computed(() =>
  t('budgetWhere.title', { amount: formatMoney(String(view.value?.income ?? 0), { decimals: 0, currency: props.screen.currency.value }) }),
)
const TONE = { spending: 'font-medium', left: 'font-medium text-success' } as Record<string, string>
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="where-lines" data-where-lines>
    <BudgetCardHeader :title="title" :link="props.to ? t('budgetOne.where.more') : undefined" :to="props.to" data-where-more />
    <SectionState
      :loading="props.screen.report.isPending.value"
      :error="props.screen.report.error.value"
      :rows="5"
      compact
      @retry="props.screen.report.refetch()"
    >
      <div class="grid px-4 pb-3">
        <!-- A line leads to what it is made of (LINKS-AUDIT, Budget): the month's operations, the people, the capital. -->
        <Interactive v-for="line in view?.lines ?? []" :key="line.key" as-child kind="row" bleed class="rounded-none">
          <RouterLink
            :to="whereLineTo(line.key, props.screen.month.value)"
            class="group/line flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0"
            :data-where-line="line.key"
          >
            <span class="text-muted-foreground underline-offset-4 group-hover/line:text-foreground group-hover/line:underline">
              {{ t(`budgetWhere.line.${line.key}`) }}
            </span>
            <Money class="tabular-nums" :class="TONE[line.key] ?? 'text-muted-foreground'" :amount="line.value" :currency="props.screen.currency.value" :decimals="0" />
          </RouterLink>
        </Interactive>
      </div>
    </SectionState>
  </Card>
</template>
