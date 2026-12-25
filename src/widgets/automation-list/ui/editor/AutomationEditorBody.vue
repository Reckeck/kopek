<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { AutomationBackdateDialog } from '@/features/automation-backdate'
import { AutomationSimulationDialog } from '@/features/automation-simulate'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { DetailPanelScroll } from '@/shared/ui/detail-panel'

import type { GoalKit } from '../../model/goal-kit'
import type { AutomationEditor } from '../../model/use-automation-editor'
import { useEditorMenu } from '../../model/use-editor-menu'
import { useMine } from '../../model/use-mine'
import GoalPicker from './GoalPicker.vue'

/**
 * What the panel or the phone's sheet holds, under a head like every detail panel's (title, room for «×»): the goal
 * picker («Новая автоматизация»), a goal's form (the goal's name) or an automation's editor (its name). One «⋯», in the
 * head of an existing one (`useEditorMenu`): on/off, «Проверить», «Запустить», «Задним числом (N)», «Удалить» (the
 * form's own removal, with its undo). The form sits under the head with the panel's inset (`px-6`; the form has none of its own);
 * the head stays put and the form scrolls only between it and its buttons (`GoalShell`). `ownClose`: the phone's sheet — its
 * «×» sits in this head (the sheet's own one is placed for a top inset).
 */
const props = defineProps<{ editor: AutomationEditor; kit: GoalKit; ownClose?: boolean }>()
const { t } = useI18n()
const { list } = useMine()
const form = useTemplateRef<{ remove: () => void }>('form')

const state = computed(() => props.editor.state.value)
const item = computed(() => {
  const now = state.value
  return now?.mode === 'edit' ? (list.data.value?.find((entry) => entry.id === now.id) ?? null) : null
})
const title = computed(() => {
  const now = state.value
  if (now?.mode === 'edit') return item.value?.name ?? ''
  if (now?.mode === 'goal') return t(props.kit.goals.find((card) => card.goal === now.goal)?.titleKey ?? 'automationsManager.newTitle')
  return t('automationsManager.newTitle')
})
const { menu, checkOpen, backdateOpen, enable } = useEditorMenu(item, () => form.value?.remove())
const head = useTemplateRef<HTMLElement>('head')
/** A dialog opened from «⋯» gives the focus back to «⋯» when it closes: the menu item it came from is gone by then. */
watch([checkOpen, backdateOpen], (now, was) => {
  if (now.some(Boolean) || !was.some(Boolean)) return
  void nextTick().then(() => head.value?.querySelector<HTMLElement>('button[aria-label]')?.focus())
})
</script>

<template>
  <div v-if="state" class="flex min-h-0 min-w-0 flex-1 flex-col" :data-automation-editor="state.mode">
    <header ref="head" :class="['flex shrink-0 items-center gap-1 px-6 pt-4 pb-3', props.ownClose ? 'pe-3' : 'pe-14']" data-automation-editor-head>
      <h2 class="min-w-0 flex-1 truncate text-lg font-semibold">{{ title }}</h2>
      <ActionMenu v-if="menu.length" :actions="menu" :label="t('automations.actions')" data-automation-editor-menu />
      <Button v-if="props.ownClose" variant="ghost" size="icon" :aria-label="t('actions.close')" data-automation-editor-close @click="props.editor.close">
        <X class="size-5" />
      </Button>
    </header>
    <div class="flex min-h-0 min-w-0 flex-1 flex-col px-6 pb-6">
      <DetailPanelScroll v-if="state.mode === 'pick'"><GoalPicker :goals="props.kit.goals" @pick="props.editor.pick" /></DetailPanelScroll>
      <component
        :is="props.kit.form"
        v-else-if="state.mode === 'goal'"
        :goal="state.goal"
        :automation-id="null"
        :kind="null"
        :account="props.editor.account.value"
        @saved="props.editor.close"
        @close="props.editor.close"
      />
      <component
        :is="props.kit.form"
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
    <template v-if="item">
      <AutomationBackdateDialog v-model:open="backdateOpen" :automation-id="item.id" :name="item.name" :edit-schedule="() => undefined" />
      <AutomationSimulationDialog v-model:open="checkOpen" :automation-id="item.id" :name="item.name" :inactive="!item.active" @enable="enable" />
    </template>
  </div>
</template>
