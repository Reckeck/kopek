<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { newLimitRequest, withoutNewLimit } from '@/widgets/budget-list'
import { BudgetDialog, LimitEditor } from '@/features/budget-edit'

/**
 * The editors of the Budget page's limits (Q36, owner 27.11: limits are edited in place on the one Budget page).
 * A category's limit, new or stored, opens the keypad editor (boards 527781, 993833); another limit or a new one
 * without a category the generic form. A `?new=limit&category=` link (the palette, the spent glance, an old
 * `/money/plan?new=limit` address) opens them here too, then leaves the address.
 */
const props = defineProps<{ disabled?: boolean }>()
const route = useRoute()
const router = useRouter()

const dialogOpen = ref(false)
const limitOpen = ref(false)
const editing = ref<Budget | null>(null)
const presetCategory = ref('')
const isCategory = (budget: Budget) => typeof budget.target === 'object' && 'category' in budget.target

function openNew(category = '') {
  editing.value = null
  presetCategory.value = category
  if (category) limitOpen.value = true
  else dialogOpen.value = true
}
function openEdit(budget: Budget) {
  editing.value = budget
  presetCategory.value = ''
  if (isCategory(budget)) limitOpen.value = true
  else dialogOpen.value = true
}

watch(
  () => route.query,
  (query) => {
    const request = props.disabled ? null : newLimitRequest(query)
    if (!request) return
    openNew(request.category)
    void router.replace({ query: withoutNewLimit(query) })
  },
  { immediate: true },
)

defineExpose({ openNew, openEdit })
</script>

<template>
  <BudgetDialog v-model:open="dialogOpen" :budget="editing" :category="presetCategory" />
  <LimitEditor v-model:open="limitOpen" :budget="editing" :category="presetCategory" />
</template>
