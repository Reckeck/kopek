<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SectionState } from '@/shared/ui/section-state'
import { formatMonthKey } from '@/shared/lib/format'
import { FOCUS_ATTR, flashRow } from '@/shared/lib/use-focus-row'

import { useLimitsFillActions } from '../model/use-limits-fill-actions'
import { useLimitsSheet } from '../model/use-limits-sheet'
import LimitRow from './LimitRow.vue'
import LimitsTotal from './LimitsTotal.vue'
import NoLimitRow from './NoLimitRow.vue'

/**
 * «Лимиты» (mockup «Бюджет — подменю»): the one place for the limits — the month's flexible total with its pace bar and
 * what is free, every limit with its sum edited in place, the categories that spend without one («Поставить N»), and the
 * fills from history. `focusCategoryId` (a category's key, or a limit's id for a wallet) scrolls to that row and lights it.
 */
const props = defineProps<{ month: string; focusCategoryId?: string }>()
const open = defineModel<boolean>('open', { default: false })
const { t, locale } = useI18n()

const data = useLimitsSheet(
  () => props.month,
  open,
  () => props.focusCategoryId ?? '',
)
const { rows } = data
const actions = useLimitsFillActions(
  () => props.month,
  () => rows.value.map((row) => row.budget),
  data.histories,
)
const month = computed(() => formatMonthKey(props.month, { month: 'long' }, locale.value))
const focusOf = (budget: Budget) => data.categoryOf(budget) ?? budget.id

let flashTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => [open.value, props.focusCategoryId, data.budgets.ready.value, data.withoutLimit.value.length] as const,
  async ([isOpen, focus, ready]) => {
    if (!isOpen || !focus || !ready) return
    await nextTick()
    const row = [...document.querySelectorAll<HTMLElement>(`[data-overlay="budget-limits"] [${FOCUS_ATTR}]`)].find(
      (node) => node.getAttribute(FOCUS_ATTR) === focus,
    )
    if (!row) return
    clearTimeout(flashTimer)
    flashTimer = flashRow(row)
  },
  { flush: 'post' },
)
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="budget-limits" :title="t('budgetSheets.limits.title', { month })">
    <div class="grid gap-4" data-budget-limits>
      <SectionState :loading="data.budgets.loading.value" :error="data.budgets.error.value" skeleton="list" compact @retry="data.budgets.refetch()">
        <LimitsTotal
          :total="data.totalRow.value"
          :limits="data.limits.value"
          :free="data.free.value"
          :pace="data.pace.value"
          :suggested="data.suggestedTotal.value"
          :currency="data.currency.value"
        />
        <section v-if="rows.length" class="grid" data-limits-with>
          <h3 class="text-xs font-medium tracking-wide text-muted-foreground uppercase">{{ t('budgetSheets.limits.with') }}</h3>
          <p class="pb-1 text-xs text-muted-foreground">{{ t('budgetSheets.limits.withHint') }}</p>
          <div class="divide-y divide-border">
            <LimitRow
              v-for="row in rows"
              :key="row.budget.id"
              :budget="row.budget"
              :status="row.status"
              :name="row.name"
              :usual="data.usualOfCategory(data.categoryOf(row.budget))"
              :focus-id="focusOf(row.budget)"
            />
          </div>
        </section>
        <p v-else class="text-sm text-muted-foreground" data-limits-none>{{ t('budgetSheets.limits.none') }}</p>
        <section v-if="data.withoutLimit.value.length" class="grid" data-limits-without>
          <h3 class="pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{{ t('budgetSheets.limits.without') }}</h3>
          <div class="divide-y divide-border">
            <NoLimitRow v-for="row in data.withoutLimit.value" :key="row.key" :row="row" :currency="data.currency.value" />
          </div>
        </section>
      </SectionState>
    </div>
    <template #footer>
      <Button variant="outline" :disabled="actions.pending.value || actions.idle.value.last" data-limits-fill="last" @click="actions.apply('last')">
        {{ actions.previous.value }}
      </Button>
      <Button :disabled="actions.pending.value || actions.idle.value.average" data-limits-fill="average" @click="actions.apply('average')">
        {{ t('budgetSheets.limits.average') }}
      </Button>
    </template>
  </Dialog>
</template>
