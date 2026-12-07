<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Split } from 'lucide-vue-next'

import { DistributionEditor } from '@/features/income-distribute'
import { IncomePartsEditor } from '@/features/income-parts'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Dialog } from '@/shared/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { type SplitMode, emptySplit, splitTyped, startMode } from '../../lib/quick-income-split'
import type { QuickSplitState } from '../../model/use-quick-split'

/**
 * The chip «Разложить по счетам» of a new income and its sheet (boards «Income to several accounts», «Distribute income»;
 * spec B9, B10): a switch «Пришло частями / Раскладываю сам» chosen before the rows, a switch after rows were typed asks
 * first and clears them. The rows are the shared editors; the save carries them (`useQuickSplit`).
 */
const props = defineProps<{ state: QuickSplitState; storeId: string; amount: string; currency: string }>()
const { t } = useI18n()
const { split, sheet, tried, preview } = props.state
const pending = ref<SplitMode | null>(null)
const MODES: SplitMode[] = ['parts', 'distribute']

const label = computed(() => {
  const { mode, parts, rows } = split.value
  if (mode === 'parts') return t('quickSplit.chipParts', { n: parts.length })
  if (mode === 'distribute') return t('quickSplit.chipDistribute', { n: rows.length })
  return t('quickSplit.chip')
})

function choose(mode: SplitMode) {
  if (mode === split.value.mode) return
  if (split.value.mode && splitTyped(split.value)) pending.value = mode
  else switchTo(mode)
}
function switchTo(mode: SplitMode) {
  split.value = startMode(mode, props.storeId, props.amount)
  tried.value = false
  pending.value = null
}
function remove() {
  split.value = emptySplit()
  sheet.value = false
}
</script>

<template>
  <Button
    type="button"
    :variant="split.mode ? 'default' : 'outline'"
    class="gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4"
    :class="split.mode ? '' : 'border-dashed bg-card text-muted-foreground'"
    data-quick-split-chip
    data-tour="quick-split"
    @click="sheet = true"
  >
    <Split aria-hidden="true" /><span class="truncate">{{ label }}</span>
  </Button>
  <Dialog v-model:open="sheet" :title="t('quickSplit.title')" :description="t('quickSplit.hint')" size="sheet" plain overlay="quick-split">
    <div class="grid gap-4" data-quick-split>
      <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" :model-value="split.mode ?? ''" @update:model-value="choose($event as SplitMode)">
        <ToggleGroupItem v-for="mode in MODES" :key="mode" :value="mode" class="flex-1 whitespace-nowrap px-3" :data-quick-split-mode="mode">
          {{ t(`quickSplit.mode.${mode}`) }}
        </ToggleGroupItem>
      </ToggleGroup>
      <p v-if="!split.mode" class="text-sm text-muted-foreground">{{ t('quickSplit.choose') }}</p>
      <IncomePartsEditor v-else-if="split.mode === 'parts'" v-model="split.parts" :total="props.amount" :currency="props.currency" :tried="tried" />
      <DistributionEditor
        v-else
        v-model:rows="split.rows"
        :currency="props.currency"
        :income-store="props.storeId"
        :preview="preview.data.value"
        :tried="tried"
      />
    </div>
    <template #footer>
      <Button size="lg" type="button" class="flex-1" data-quick-split-done @click="sheet = false">{{ t('quickSplit.done') }}</Button>
      <Button size="lg" type="button" variant="outline" class="px-5" :disabled="!split.mode" data-quick-split-remove @click="remove">
        {{ t('quickSplit.remove') }}
      </Button>
    </template>
  </Dialog>
  <ConfirmDialog
    :open="pending !== null"
    :title="t('quickSplit.switchTitle')"
    :description="t('quickSplit.switchHint')"
    :confirm-label="t('quickSplit.switch')"
    overlay="quick-split-switch"
    @update:open="(value: boolean) => !value && (pending = null)"
    @confirm="pending && switchTo(pending)"
  />
</template>
