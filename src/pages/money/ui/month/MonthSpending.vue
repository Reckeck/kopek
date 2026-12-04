<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Plus } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { SectionState } from '@/shared/ui/section-state'

import { spendingRows, weeklySpend } from '../../lib/no-limits'
import { useLimitsInvite } from '../../model/use-limits-invite'
import type { MonthView } from '../../model/use-month-view'
import type { WhereScreen } from '../../model/use-where-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'
import LimitsInvite from './LimitsInvite.vue'

/**
 * «Траты по категориям» of a month without limits (Q117): the month's categories biggest first with their sum, their
 * share of the spending and a bar; a row opens the category's month. The running month offers a limit per row
 * («Лимит +» always with a mouse, «⋯» on touch, `add`) and the invitation to set limits at the top. A closed month
 * only reads.
 */
const props = defineProps<{ view: MonthView; screen: WhereScreen }>()
const emit = defineEmits<{ add: [category?: string] }>()
const { t } = useI18n()
const categories = useCategories()
const invite = useLimitsInvite()

const editable = computed(() => !props.view.isPast.value)
const currency = computed(() => props.screen.tree.data.value?.meta.currency)
const loading = computed(() => props.screen.tree.report.isPending.value)
const pace = computed(() => props.view.pace.data.value)
const perWeek = computed(() => (pace.value ? weeklySpend(Number(pace.value.spent.value), pace.value.day) : null))
const name = (key: string) => categoryKeyLabel(key, categories.data.value, t)
const monthOf = (key: string) => ({
  name: 'money-category',
  params: { key },
  query: props.view.shown.query.value.month ? { month: props.view.shown.query.value.month } : {},
})
const menuOf = (key: string) => [{ id: 'limit', label: t('budgetNoLimits.limitFor'), icon: Plus, run: () => emit('add', key) }]
const rows = computed(() =>
  spendingRows(props.screen.categories.value).map((row) => ({
    ...row,
    name: name(row.key),
    icon: categoryIcon(row.key),
    shareText: t('budgetNoLimits.share', { share: row.share }),
    to: monthOf(row.key),
    menu: menuOf(row.key),
  })),
)

/** The blocks below wait for the rows (rule 17), as they do for the limits. */
const drawn = defineModel<boolean>('drawn', { default: false })
watchEffect(() => {
  if (!loading.value) drawn.value = true
})
// Always shown with a mouse (owner 04.12: a button that appears on hover «выглядит странно»); a phone has the «⋯» menu.
const LIMIT = 'relative z-10 shrink-0 gap-1 pointer-coarse:hidden'
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="budget-spending" data-month-spending>
    <BudgetCardHeader :title="t('budgetNoLimits.spending.title')" />
    <LimitsInvite
      v-if="editable && invite.shown.value && rows.length"
      :per-week="perWeek"
      :currency="pace?.currency"
      @add="emit('add')"
      @later="invite.dismiss()"
    />
    <SectionState
      :loading="loading"
      :error="props.screen.tree.report.error.value"
      :empty="!rows.length"
      :empty-title="t('budgetNoLimits.spending.empty')"
      :rows="4"
      @retry="props.screen.tree.report.refetch()"
    >
      <div class="divide-y divide-border">
        <div v-for="row in rows" :key="row.key" class="group/row relative flex items-center gap-3 px-4 py-3" data-spending-row>
          <Button as-child variant="ghost" size="block" class="absolute inset-0 rounded-none p-0 hover:bg-transparent pointer-fine:hover:bg-muted/50">
            <RouterLink :to="row.to" :aria-label="row.name" data-spending-row-open />
          </Button>
          <IconBadge :icon="row.icon" size="sm" class="pointer-events-none relative shrink-0" />
          <span class="pointer-events-none relative grid min-w-0 flex-1 gap-1">
            <span class="flex items-baseline gap-2">
              <span class="min-w-0 flex-1 truncate text-base font-medium">{{ row.name }}</span>
              <span class="shrink-0 text-sm text-muted-foreground tabular-nums">{{ row.shareText }}</span>
              <Money class="shrink-0 text-base font-medium" :amount="row.amount" :currency="currency" :decimals="0" />
            </span>
            <ProgressBar :value="row.bar" tone="primary" :label="row.name" />
          </span>
          <template v-if="editable">
            <Button variant="outline" size="sm" :class="LIMIT" data-spending-limit @click="emit('add', row.key)">
              {{ t('budgetNoLimits.limit') }}<Plus class="size-4" />
            </Button>
            <ActionMenu
              class="relative z-10 pointer-fine:hidden"
              :actions="row.menu"
              :label="t('budgetNoLimits.menu')"
              :sheet="{ title: row.name }"
            />
          </template>
        </div>
      </div>
    </SectionState>
  </Card>
</template>
