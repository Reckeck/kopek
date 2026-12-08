<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useOperationTemplates } from '@/entities/operation-template'
import {
  DistributionEditor,
  type SplitRow,
  emptyRow,
  rowProblem,
  rowsOfRule,
  useIncomeDistribute,
} from '@/features/income-distribute'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

/**
 * B14: a quick add from a template whose rule asks to confirm saved the income whole; this sheet opens over the stored
 * income with the rule's rows (`preview_distribution`, source `stored`). «Разложить» calls `distribute_income`;
 * «Не раскладывать» leaves the income as it is. Mounted while asked; closing it says `close`.
 */
const props = defineProps<{ income: Transaction; templateId: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const templates = useOperationTemplates()
const open = ref(true)
watch(open, (isOpen) => !isOpen && emit('close'))
const income = ref(props.income)
const body = computed(() => ('topup' in income.value ? income.value.topup : null))
const rule = computed(() => templates.data.value?.find((template) => template.id === props.templateId)?.distribution)
const ruleRows = rowsOfRule(rule.value?.rows ?? [])
const rows = ref<SplitRow[]>(ruleRows.length ? ruleRows : [emptyRow()])
const keepMin = ref(rule.value?.keep_on_card_min ?? '')
const tried = ref(false)
const { preview, save } = useIncomeDistribute(income, rows, keepMin, open)

function submit() {
  tried.value = true
  if (rows.value.some((row) => rowProblem(row, body.value?.store_id ?? ''))) return
  if (!preview.data.value || preview.data.value.over) return
  save.mutate({ rows: rows.value, preview: preview.data.value, before: null }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('quickSplit.askTitle')" :description="t('quickSplit.askHint')" size="sheet" plain overlay="quick-split-ask">
    <form v-if="body" id="quick-split-ask" novalidate data-quick-split-ask @submit.prevent="submit">
      <DistributionEditor
        v-model:rows="rows"
        :currency="body.asset.symbol"
        :income-store="body.store_id"
        :preview="preview.data.value"
        :tried="tried"
      />
    </form>
    <template #footer>
      <Button size="lg" type="submit" form="quick-split-ask" class="flex-1" :loading="save.isPending.value" data-quick-split-ask-save>
        {{ t('incomeSplit.save') }}
      </Button>
      <Button size="lg" type="button" variant="outline" class="px-5" @click="open = false">{{ t('quickSplit.askLeave') }}</Button>
    </template>
  </Dialog>
</template>
