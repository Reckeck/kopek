<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useDocumentPacks } from '@/entities/document'
import { useDuplicateTemplate } from '@/features/document-template-edit'
import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

/** «Новый шаблон»: the country pack and kind it starts from, and its name; the editor opens on it (T146). */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const router = useRouter()
const packs = useDocumentPacks()
const pack = ref('ru')
const kind = ref<DocumentKind>('invoice')
const name = ref('')
watch(open, (isOpen) => {
  if (isOpen) name.value = ''
})
const packOptions = computed(() => (packs.data.value ?? []).map((entry) => ({ value: entry.id, label: t(`documents.pack.${entry.id}`) })))
const form = useFormValidation(() => ({ name: required(name.value) }), { resetOn: open })
const duplicate = useDuplicateTemplate((template) => {
  open.value = false
  void router.push({ name: 'document-template', params: { id: template.id } })
})
const submit = () => duplicate.mutate({ pack: pack.value, kind: kind.value, name: name.value.trim() })
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="template-new"
    :title="t('docTemplates.new')"
    size="sm"
    form-id="template-new-form"
    :submit-label="t('documents.create')"
    :pending="duplicate.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-template-new>
      <ToggleGroup v-model="kind" type="single" variant="segmented" :spacing="1" class="w-full">
        <ToggleGroupItem v-for="value in ['invoice', 'act', 'contract'] as const" :key="value" :value="value" class="flex-1">
          {{ t(`documents.kind.${value}`) }}
        </ToggleGroupItem>
      </ToggleGroup>
      <FormField for="template-new-pack" :label="t('documents.series')">
        <OptionPicker id="template-new-pack" v-model="pack" :title="t('documents.series')" :options="packOptions" />
      </FormField>
      <FormField for="template-new-name" :label="t('docTemplates.name')" required :error="form.error('name')">
        <Input id="template-new-name" v-model="name" data-template-new-name />
      </FormField>
    </div>
  </FormDialog>
</template>
