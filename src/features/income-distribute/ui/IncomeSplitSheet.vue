<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { type SplitRow, emptyRow, rowProblem, rowsOfParts } from '../lib/split-rows'
import { useIncomeDistribute } from '../model/use-income-distribute'
import DistributionEditor from './DistributionEditor.vue'

/**
 * «Разложить по счетам» of a saved income, and «Изменить раскладку» of a distributed one (`parts`: the stored parts it
 * starts from; boards «Distribute income», «Edit distribution»; spec B8-B11, B15). The rows are `DistributionEditor`'s;
 * «Разложить» books one linked transfer per account row. A row with a problem, or rows over the income, show their
 * message and nothing is sent; the focus goes to the first wrong field (rule 13).
 */
const props = defineProps<{ income: Transaction; parts?: DistributionPart[] | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const body = computed(() => ('topup' in props.income ? props.income.topup : null))
const currency = computed(() => body.value?.asset.symbol ?? '')
const incomeStore = computed(() => body.value?.store_id ?? '')
const editing = computed(() => Boolean(props.parts?.length))
const rows = ref<SplitRow[]>([emptyRow()])
const keepMin = ref('')
const tried = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  const stored = props.parts?.length ? rowsOfParts(props.parts) : []
  rows.value = stored.length ? stored : [emptyRow()]
  keepMin.value = ''
  tried.value = false
})

const { preview, save } = useIncomeDistribute(toRef(props, 'income'), rows, keepMin, open)

function submit() {
  tried.value = true
  const bad = rows.value.findIndex((row) => rowProblem(row, incomeStore.value))
  if (bad >= 0) {
    const problem = rowProblem(rows.value[bad], incomeStore.value)
    const field = problem === 'store' || problem === 'sameStore' ? 'store' : 'amount'
    document.getElementById(`income-split-${field}-${bad}`)?.focus()
    return
  }
  if (!preview.data.value || preview.data.value.over) return
  save.mutate(
    { rows: rows.value, preview: preview.data.value, before: editing.value ? (props.parts ?? null) : null },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t(editing ? 'incomeSplit.editTitle' : 'incomeSplit.title')"
    :description="t('incomeSplit.hint')"
    size="sheet"
    plain
    overlay="income-split"
  >
    <form id="income-split" novalidate data-income-split @submit.prevent="submit">
      <DistributionEditor
        v-model:rows="rows"
        v-model:keep-min="keepMin"
        :currency="currency"
        :income-store="incomeStore"
        :preview="preview.data.value"
        :tried="tried"
      />
    </form>
    <template #footer>
      <Button size="lg" type="submit" form="income-split" class="flex-1" :disabled="save.isPending.value" :loading="save.isPending.value" data-income-split-save>
        {{ t(editing ? 'actions.save' : 'incomeSplit.save') }}
      </Button>
      <Button size="lg" type="button" variant="outline" class="px-5" @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
