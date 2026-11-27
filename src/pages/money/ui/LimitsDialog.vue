<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { BudgetList } from '@/widgets/budget-list'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import LimitsSummary from './LimitsSummary.vue'

/**
 * The month's limits on a phone, where the plan board (439483) draws none: «Лимиты ›» of the month's categories
 * and the plan's «⋯» open them here (board 528012): what is free after them and the chips that set them from history
 * over the list, each row opening its editor, a new one from the foot.
 */
const open = defineModel<boolean>('open', { default: false })
/** `formOnly`: opened by a `?new=limit` link, so it closes when that form does (one layer, not two). */
const props = defineProps<{ formOnly?: boolean }>()
const { t } = useI18n()
const list = ref<InstanceType<typeof BudgetList> | null>(null)
watch(
  () => list.value?.formOpen,
  (formOpen, was) => {
    if (props.formOnly && was && !formOpen) open.value = false
  },
)
</script>

<template>
  <Dialog v-model:open="open" :title="t('budgetScreen.monthLimits')" overlay="budget-limits">
    <LimitsSummary class="mb-4" />
    <div class="-mx-4 -mb-4"><BudgetList ref="list" editable /></div>
    <template #footer>
      <Button variant="outline" class="w-full" data-budget-new @click="list?.openNew()"><Plus class="size-4" />{{ t('budget.new') }}</Button>
    </template>
  </Dialog>
</template>
