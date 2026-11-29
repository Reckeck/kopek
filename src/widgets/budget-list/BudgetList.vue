<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Pencil, Plus } from 'lucide-vue-next'

import { BudgetDialog, LimitEditor } from '@/features/budget-edit'
import { budgetEntity } from '@/shared/lib/entity-link'
import { useFocusRow } from '@/shared/lib/use-focus-row'
import { Button, buttonVariants } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { SectionState } from '@/shared/ui/section-state'

import { newLimitRequest, withoutNewLimit } from './lib/new-limit-link'
import { useBudgetRows } from './model/use-budget-rows'
import BudgetRow from './ui/BudgetRow.vue'

/**
 * The limits as rows of «Лимиты на месяц» (board 439865), meant for a flush card that brings its own head.
 * With `editable` a row opens the limit's editor (where it is also deleted) and `openNew` the new-limit dialog.
 */
const props = withDefaults(defineProps<{ editable?: boolean }>(), { editable: false })

const { t } = useI18n()
const { rows, ready, loading, error, empty, refetch } = useBudgetRows()
useFocusRow(ready)

const dialogOpen = ref(false)
/** A category's limit, new or stored, opens the keypad editor (boards 527781, 993833); the rest the generic form. */
const limitOpen = ref(false)
const editing = ref<Budget | null>(null)
const presetCategory = ref('')
const isCategory = (budget: Budget) => typeof budget.target === 'object' && 'category' in budget.target
function openNew() {
  editing.value = null
  presetCategory.value = ''
  dialogOpen.value = true
}
function openEdit(budget: Budget) {
  editing.value = budget
  if (isCategory(budget)) limitOpen.value = true
  else dialogOpen.value = true
}

/** `?new=limit&category=` (the palette, the spent glance) opens the new-limit dialog, then leaves the address. */
const route = useRoute()
const router = useRouter()
watch(
  () => route.query,
  (query) => {
    const request = props.editable ? newLimitRequest(query) : null
    if (!request) return
    editing.value = null
    presetCategory.value = request.category
    if (request.category) limitOpen.value = true
    else dialogOpen.value = true
    void router.replace({ query: withoutNewLimit(query) })
  },
  { immediate: true },
)

/** `formOpen`: whether the limit's editor is up (a holder that opened only for it closes with it). */
const formOpen = computed(() => dialogOpen.value || limitOpen.value)
defineExpose({ openNew, formOpen })
/** The right click on a limit: «Изменить лимит» where the list edits, then the limit's card actions. */
const ownActions = (budget: Budget) =>
  props.editable ? [{ id: 'edit', label: t('budget.edit'), icon: Pencil, run: () => openEdit(budget) }] : []
</script>

<template>
  <SectionState :loading="loading" :error="error" skeleton="list" compact @retry="refetch()">
    <div v-if="empty" class="px-4 pb-4">
      <EmptyState compact :title="t('budget.empty')">
        <Button v-if="props.editable" data-budget-new @click="openNew"><Plus class="size-4" />{{ t('budget.new') }}</Button>
        <RouterLink v-else :to="{ name: 'money', query: { new: 'limit' } }" :class="buttonVariants({ variant: 'outline' })">{{ t('budget.setUp') }}</RouterLink>
      </EmptyState>
    </div>
    <div v-else class="divide-y divide-border">
      <EntityMenu
        v-for="row in rows"
        :key="row.budget.id"
        :target="budgetEntity(row.budget)"
        :title="row.name"
        :actions="ownActions(row.budget)"
      >
      <BudgetRow
        :budget="row.budget"
        :status="row.status"
        :name="row.name"
        @edit="props.editable && openEdit(row.budget)"
      />
      </EntityMenu>
    </div>
  </SectionState>
  <template v-if="props.editable">
    <BudgetDialog v-model:open="dialogOpen" :budget="editing" :category="presetCategory" />
    <LimitEditor v-model:open="limitOpen" :budget="editing" :category="presetCategory" />
  </template>
</template>
