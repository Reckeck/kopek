<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trash2, X } from 'lucide-vue-next'

import { AUTOMATION_GOALS, AutomationGoalForm } from '@/widgets/automation-goal-forms'
import { useMine, useMineMenu } from '@/widgets/automation-list'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'

import type { useAutomationEditor } from '../../model/use-automation-editor'
import GoalPicker from './GoalPicker.vue'

/**
 * What the panel or the phone's sheet holds, under a head like every detail panel's (title, room for «×»): the goal
 * picker («Новая автоматизация»), a goal's form (the goal's name) or an automation's editor (its name). One «⋯», in the
 * head of an existing one: on/off, «Запустить», «Удалить» (the form's own removal, with its undo). The form sits
 * under the head with the panel's inset (`px-6`; the form has none of its own). `ownClose`: the phone's sheet — its
 * «×» sits in this head (the sheet's own one is placed for a top inset).
 */
const props = defineProps<{ editor: ReturnType<typeof useAutomationEditor>; ownClose?: boolean }>()
const { t } = useI18n()
const { list } = useMine()
const menuOf = useMineMenu()
const form = useTemplateRef<{ remove: () => void }>('form')

const state = computed(() => props.editor.state.value)
const item = computed(() => {
  const now = state.value
  return now?.mode === 'edit' ? (list.data.value?.find((entry) => entry.id === now.id) ?? null) : null
})
const title = computed(() => {
  const now = state.value
  if (now?.mode === 'edit') return item.value?.name ?? ''
  if (now?.mode === 'goal') return t(AUTOMATION_GOALS.find((card) => card.goal === now.goal)?.titleKey ?? 'automationsManager.newTitle')
  return t('automationsManager.newTitle')
})
const menu = computed<UiAction[]>(() =>
  item.value
    ? [
        ...menuOf(item.value),
        { id: 'delete', label: t('actions.delete'), icon: Trash2, destructive: true, separated: true, run: () => form.value?.remove() },
      ]
    : [],
)
</script>

<template>
  <div v-if="state" class="flex flex-col" :data-automation-editor="state.mode">
    <header :class="['flex shrink-0 items-center gap-1 px-6 pt-4 pb-3', props.ownClose ? 'pe-3' : 'pe-14']" data-automation-editor-head>
      <h2 class="min-w-0 flex-1 truncate text-lg font-semibold">{{ title }}</h2>
      <ActionMenu v-if="menu.length" :actions="menu" :label="t('automations.actions')" data-automation-editor-menu />
      <Button v-if="props.ownClose" variant="ghost" size="icon" :aria-label="t('actions.close')" data-automation-editor-close @click="props.editor.close">
        <X class="size-5" />
      </Button>
    </header>
    <div class="px-6 pb-6">
      <GoalPicker v-if="state.mode === 'pick'" @pick="props.editor.pick" />
      <AutomationGoalForm
        v-else-if="state.mode === 'goal'"
        :goal="state.goal"
        :automation-id="null"
        :kind="null"
        :account="props.editor.account.value"
        @saved="props.editor.close"
        @close="props.editor.close"
      />
      <AutomationGoalForm
        v-else
        ref="form"
        :key="state.id"
        :goal="null"
        :automation-id="state.id"
        :kind="state.kind"
        :account="props.editor.account.value"
        @saved="props.editor.close"
        @close="props.editor.close"
      />
    </div>
  </div>
</template>
