<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { useIsPhone } from '@/shared/lib/phone'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Collapsible, CollapsibleContent } from '@/shared/ui/collapsible'
import { SectionState } from '@/shared/ui/section-state'

import PlanAfter from './PlanAfter.vue'
import PlanProjectionChart from './PlanProjectionChart.vue'
import PlanSummaryLine from './PlanSummaryLine.vue'

/**
 * What the plan gives (budget rework 5.3, the dialog's right side): the balance of the everyday accounts by day with
 * an account picker (all of them summed by default, D6) and the split of the income was → will be. On a phone it is a
 * two-line summary pinned under the title that opens to the same chart and table.
 */
const props = defineProps<{ preview: PlanPreview | undefined; loading: boolean; error: unknown }>()
const emit = defineEmits<{ retry: [] }>()
const storeId = defineModel<string>('storeId', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const tree = useStoreTree()
const everyday = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => node.store.purpose === 'everyday' && node.store.kind !== 'liability'))
/** Phone: whether the summary is opened to the chart and the table. */
const expanded = defineModel<boolean>('expanded', { default: false })
const open = computed(() => !phone.value || expanded.value)
</script>

<template>
  <SectionState :loading="props.loading && !props.preview" :error="props.error" skeleton="chart" compact @retry="emit('retry')">
    <Collapsible v-if="props.preview" :open="open" class="grid min-w-0 gap-3" data-plan-preview :data-changed="props.preview.changed || undefined">
      <PlanSummaryLine v-if="phone" :preview="props.preview" :open="expanded" @toggle="expanded = !expanded" />
      <CollapsibleContent>
        <div class="grid min-w-0 gap-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-medium">{{ t('budgetSheets.plan.chart.title') }}</h3>
            <StoreNodeSelect
              id="plan-account"
              v-model="storeId"
              :nodes="everyday"
              variant="chip"
              :empty-label="t('budgetSheets.plan.chart.allAccounts')"
              :placeholder="t('budgetSheets.plan.chart.allAccounts')"
              data-plan-account
            />
          </div>
          <PlanProjectionChart :preview="props.preview" />
          <PlanAfter :preview="props.preview" class="border-t border-border pt-3" />
        </div>
      </CollapsibleContent>
    </Collapsible>
  </SectionState>
</template>
