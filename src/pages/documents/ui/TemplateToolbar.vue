<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Redo2, Undo2 } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { OptionPicker } from '@/shared/ui/option-picker'

import type { useTemplateDraft } from '../model/use-template-draft'

/** Undo / redo, the versions, «Проверить» and «Сохранить версию» of the template editor (T146/T147). */
const props = defineProps<{ template: DocumentTemplate; draft: ReturnType<typeof useTemplateDraft> }>()
const { t } = useI18n()
const versionOptions = computed(() =>
  [...props.template.versions].reverse().map((entry) => ({
    value: String(entry.version),
    label: t('docTemplates.version', { version: entry.version }),
    hint: entry.created_at.slice(0, 10),
  })),
)
</script>

<template>
  <div class="flex flex-col gap-2 md:flex-row md:items-center" data-template-toolbar>
    <div class="flex items-center gap-2">
    <Button variant="outline" size="icon" :disabled="!props.draft.canUndo.value" :aria-label="t('docTemplates.undo')" data-template-undo @click="props.draft.undo()">
      <Undo2 class="size-4" />
    </Button>
    <Button variant="outline" size="icon" :disabled="!props.draft.canRedo.value" :aria-label="t('docTemplates.redo')" data-template-redo @click="props.draft.redo()">
      <Redo2 class="size-4" />
    </Button>
    <OptionPicker
      model-value=""
      variant="chip"
      :title="t('docTemplates.versions')"
      :placeholder="t('docTemplates.versions')"
      :options="versionOptions"
      data-template-versions
      @update:model-value="(value: string) => props.draft.loadVersion(Number(value))"
    />
    </div>
    <div class="grid grid-cols-2 gap-2 md:ml-auto md:flex" data-button-row>
    <Button variant="outline" class="h-10" data-template-check @click="props.draft.check()">{{ t('docTemplates.check') }}</Button>
    <Button class="h-10" :loading="props.draft.saving.value" data-template-save data-tour="template-save" @click="props.draft.saveVersion()">
      {{ t('docTemplates.saveVersion') }}
    </Button>
    </div>
  </div>
</template>
