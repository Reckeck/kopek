<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { FormField } from '@/shared/ui/form-field'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'
import { Textarea } from '@/shared/ui/textarea'

import { ALWAYS_LOCKED, fieldToken, patchBlock, TEMPLATE_FIELDS, TEXT_BLOCKS, type TemplateField } from '../lib/template-blocks'

/**
 * One block (T146 «Блок», T147 right pane): shown or not, its own words with fields from the picker («ИНН
 * клиента» puts `{client.tax_id}` at the end), and a note when the block is drawn from the document itself.
 */
const props = defineProps<{ kind: BlockKind }>()
const blocks = defineModel<TemplateBlock[]>({ required: true })
const { t } = useI18n()
const block = computed(() => blocks.value.find((entry) => entry.kind === props.kind) ?? null)
const editable = computed(() => TEXT_BLOCKS.includes(props.kind))
const field = ref('')
const fieldOptions = computed(() => TEMPLATE_FIELDS.map((name) => ({ value: name, label: t(`docTemplates.field.${name}`), hint: fieldToken(name) })))
const patch = (change: Partial<TemplateBlock>) => {
  blocks.value = patchBlock(blocks.value, props.kind, change)
}
function insert(name: string) {
  if (!name || !block.value) return
  const text = block.value.text
  patch({ text: `${text}${text && !text.endsWith(' ') ? ' ' : ''}${fieldToken(name as TemplateField)}` })
  field.value = ''
}
</script>

<template>
  <div v-if="block" class="grid gap-4" :data-template-editor="props.kind">
    <SwitchRow
      :id="`template-shown-${props.kind}`"
      :model-value="!block.hidden"
      :disabled="ALWAYS_LOCKED.includes(props.kind)"
      :label="t('docTemplates.shown')"
      :hint="ALWAYS_LOCKED.includes(props.kind) ? t('docTemplates.lockedHint') : undefined"
      @update:model-value="(shown: boolean) => patch({ hidden: !shown })"
    />
    <template v-if="editable">
      <FormField :for="`template-text-${props.kind}`" :label="t('docTemplates.text')">
        <Textarea
          :id="`template-text-${props.kind}`"
          :model-value="block.text"
          rows="5"
          data-template-text
          @update:model-value="(text: string | number) => patch({ text: String(text) })"
        />
      </FormField>
      <FormField :for="`template-field-${props.kind}`" :label="t('docTemplates.insertField')">
        <OptionPicker
          :id="`template-field-${props.kind}`"
          :model-value="field"
          :title="t('docTemplates.insertField')"
          :placeholder="t('docTemplates.pickField')"
          :options="fieldOptions"
          data-template-field
          data-tour="template-field"
          @update:model-value="insert"
        />
      </FormField>
    </template>
    <p v-else class="text-sm text-muted-foreground">{{ t('docTemplates.fromDocument') }}</p>
  </div>
</template>
