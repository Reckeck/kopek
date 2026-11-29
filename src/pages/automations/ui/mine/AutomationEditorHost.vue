<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { DetailPanel } from '@/shared/ui/detail-panel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import type { useAutomationEditor } from '../../model/use-automation-editor'
import AutomationEditorBody from './AutomationEditorBody.vue'

/**
 * The editor of «Автоматизации» (spec automations-manager, «Goal picker», D6): on a desktop the detail panel beside
 * the one column, on a phone a bottom sheet with the same steps. «×», Esc or a swipe close it (drop the address keys).
 */
const props = defineProps<{ editor: ReturnType<typeof useAutomationEditor>; phone: boolean }>()
const { t } = useI18n()
const open = computed({
  get: () => props.editor.state.value !== null,
  set: (value: boolean) => {
    if (!value) props.editor.close()
  },
})
</script>

<template>
  <Sheet v-if="props.phone" v-model:open="open">
    <SheetContent overlay="automation-editor" side="bottom" hide-close class="max-h-[90dvh] w-full overflow-y-auto" data-automation-editor-sheet>
      <SheetHeader class="sr-only">
        <SheetTitle>{{ t('automationsManager.newTitle') }}</SheetTitle>
        <SheetDescription>{{ t('automationsManager.newHint') }}</SheetDescription>
      </SheetHeader>
      <AutomationEditorBody :editor="props.editor" own-close />
    </SheetContent>
  </Sheet>
  <DetailPanel
    v-else-if="open"
    :content-key="props.editor.key.value"
    :aria-label="t('automationsManager.newTitle')"
    data-automation-editor-panel
    @close="props.editor.close"
  >
    <AutomationEditorBody :editor="props.editor" />
  </DetailPanel>
</template>
