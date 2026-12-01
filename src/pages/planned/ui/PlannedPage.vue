<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, Clock } from 'lucide-vue-next'

import { ExpectedArrivedDialog, useExpectedActions } from '@/features/expected-settle'
import { Money } from '@/entities/currency'
import { useExpectedList } from '@/entities/expected'
import { useStoreTree } from '@/shared/api/queries'
import { useScreenTitle } from '@/shared/lib/page-title'
import { useIsPhone } from '@/shared/lib/phone'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { PLANNED_FILTERS, type PlannedFilter, filtered, groups, totals } from '../lib/planned-groups'
import PlannedRow from './PlannedRow.vue'

/**
 * «Запланировано и в пути» (boards «Planned and in transit», spec redesign-b v3.4, ADR 06): what is awaited and what
 * leaves, the items in transit, the planned ones and the recently done; the phone's top bar says it short (v34-q9).
 */
const { t } = useI18n()
const phone = useIsPhone()
useScreenTitle(() => t(phone.value ? 'planned.titleShort' : 'planned.title'))
const list = useExpectedList()
const tree = useStoreTree()
const names = computed(() => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])))
const filter = ref<PlannedFilter>('all')
const shown = computed(() => filtered(list.data.value ?? [], filter.value))
const sections = computed(() => groups(shown.value))
const sums = computed(() => totals(list.data.value ?? []))
const openCount = computed(() => (list.data.value ?? []).filter((item) => item.state === 'planned' || item.state === 'in_transit').length)

const actions = useExpectedActions()
const arriving = ref<ExpectedView | null>(null)
const arrivedOpen = computed({
  get: () => arriving.value !== null,
  set: (isOpen: boolean) => {
    if (!isOpen) arriving.value = null
  },
})
function pickFilter(value: unknown) {
  if (typeof value === 'string' && PLANNED_FILTERS.includes(value as PlannedFilter)) filter.value = value as PlannedFilter
}
const SECTIONS = ['transit', 'planned', 'done'] as const
</script>

<template>
  <PageColumn data-planned-page>
    <ToggleGroup
      type="single"
      variant="chip"
      :spacing="2"
      class="flex-wrap justify-start"
      :aria-label="t('planned.filter')"
      :model-value="filter"
      data-tour="planned-filter"
      @update:model-value="pickFilter"
    >
      <ToggleGroupItem v-for="value in PLANNED_FILTERS" :key="value" :value="value" class="h-10 px-4 text-sm" :data-planned-filter="value">
        {{ value === 'all' ? t('planned.filters.all', { count: openCount }) : t(`planned.filters.${value}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <Card flush class="rounded-xl p-5" data-planned-totals>
      <div class="grid grid-cols-2 gap-4">
      <div class="grid gap-1">
        <span class="text-sm text-muted-foreground">{{ t('planned.coming') }}</span>
        <Money v-if="sums.coming" :amount="sums.coming.amount" :currency="sums.coming.currency" signed flow="income" :decimals="0" class="figure" />
        <span v-else class="figure">—</span>
        <span v-if="sums.ownOnTheWay" class="text-sm text-muted-foreground">
          <i18n-t keypath="planned.ownOnTheWay"><template #sum><Money :amount="sums.ownOnTheWay.amount" :currency="sums.ownOnTheWay.currency" /></template></i18n-t>
        </span>
      </div>
      <div class="grid gap-1">
        <span class="text-sm text-muted-foreground">{{ t('planned.leaving') }}</span>
        <Money v-if="sums.leaving" :amount="-sums.leaving.amount" :currency="sums.leaving.currency" signed :decimals="0" class="figure" />
        <span v-else class="figure">—</span>
        <span v-if="sums.reserved" class="text-sm text-muted-foreground">
          <i18n-t keypath="planned.reserved"><template #sum><Money :amount="sums.reserved.amount" :currency="sums.reserved.currency" /></template></i18n-t>
        </span>
      </div>
      </div>
    </Card>
    <SectionState
      :loading="list.isPending.value"
      :error="list.error.value"
      :empty="!shown.length"
      :empty-title="t('planned.empty')"
      :empty-description="t('planned.emptyHint')"
      :rows="3"
      @retry="list.refetch()"
    >
      <template v-for="section in SECTIONS" :key="section">
        <Card v-if="sections[section].length" flush class="px-4 pt-3" :data-planned-section="section">
          <p class="text-sm font-medium text-muted-foreground">{{ t(`planned.section.${section}`, { count: sections[section].length }) }}</p>
          <ul class="divide-y divide-border">
            <PlannedRow
              v-for="item in sections[section]"
              :key="item.id"
              :item="item"
              :names="names"
              @arrived="arriving = item"
              @shift="actions.shift.mutate(item)"
              @cancel="actions.cancel.mutate(item)"
            />
          </ul>
        </Card>
      </template>
    </SectionState>
    <div class="grid grid-cols-2 gap-2" data-button-row>
      <Button class="h-11" data-planned-new="transfer" @click="openQuickAdd({ kind: 'transfer' })"><CalendarDays class="size-4" />{{ t('planned.plan') }}</Button>
      <Button variant="outline" class="h-11" data-planned-new="topup" @click="openQuickAdd({ kind: 'topup' })"><Clock class="size-4" />{{ t('planned.expect') }}</Button>
    </div>
    <ExpectedArrivedDialog v-if="arriving" v-model:open="arrivedOpen" :item="arriving" />
  </PageColumn>
</template>
