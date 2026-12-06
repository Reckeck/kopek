<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { DetailPanel } from '@/shared/ui/detail-panel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Scroller } from '@/shared/ui/scroller'

import type { GoalKit } from '../../model/goal-kit'
import { useAutomationEditor } from '../../model/use-automation-editor'
import AutomationEditorBody from './AutomationEditorBody.vue'

/**
 * The automations editor (spec automations-manager, «Goal picker», D6; Q128 — the same on «Автоматизации» and on an
 * account's page): on a desktop the detail panel beside the one column (the page's `#panel`), on a phone a bottom
 * sheet with the same steps. It reads the address (`?new=`, `?edit=&kind=`); «×», Esc or a swipe close it.
 * `kit`: the goal cards and form the page hands in; `account`: what a new automation starts on.
 */
const props = defineProps<{ kit: GoalKit; account: string | null; phone: boolean }>()
const { t } = useI18n()
const editor = useAutomationEditor(props.kit.goals, toRef(() => props.account))
const open = computed({
  get: () => editor.state.value !== null,
  set: (value: boolean) => {
    if (!value) editor.close()
  },
})
</script>

<template>
  <Sheet v-if="props.phone" v-model:open="open">
    <SheetContent overlay="automation-editor" side="bottom" hide-close class="max-h-[90dvh] w-full" data-automation-editor-sheet>
      <Scroller class="flex min-h-0 flex-1 flex-col gap-4">
      <SheetHeader class="sr-only">
        <SheetTitle>{{ t('automationsManager.newTitle') }}</SheetTitle>
        <SheetDescription>{{ t('automationsManager.newHint') }}</SheetDescription>
      </SheetHeader>
      <AutomationEditorBody :editor="editor" :kit="props.kit" own-close />
      </Scroller>
    </SheetContent>
  </Sheet>
  <DetailPanel
    v-else-if="open"
    :content-key="editor.key.value"
    :aria-label="t('automationsManager.newTitle')"
    data-automation-editor-panel
    @close="editor.close"
  >
    <AutomationEditorBody :editor="editor" :kit="props.kit" />
  </DetailPanel>
</template>
