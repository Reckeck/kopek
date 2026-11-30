<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { textOf } from '@/shared/lib/notify'
import { FormDialog } from '@/shared/ui/form-dialog'
import { SwitchRow } from '@/shared/ui/switch-row'

/**
 * «Отправить» (T145, boards «Share sheet»): the print-ready PDF saved where the user picks; the facsimile is a
 * per-document toggle, off by default, and goes on only where the contract allows it (v36-q7).
 */
const props = defineProps<{ doc: BusinessDocument; pack: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const facsimile = ref(false)
watch(open, (isOpen) => {
  if (isOpen) facsimile.value = false
})
const save = useMutation({
  mutationFn: () =>
    call<string | null>('save_document_pdf', { id: props.doc.id, pack: props.pack, facsimile: facsimile.value }),
  onSuccess: (saved) => {
    if (saved) open.value = false
  },
  meta: {
    success: (saved: unknown) =>
      saved ? { text: textOf('documents.pdfSaved'), description: String(saved) } : textOf('documents.pdfNotSaved'),
    error: 'documents.pdfFailed',
  },
})
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="document-share"
    :title="t('documents.share')"
    size="sm"
    form-id="document-share-form"
    :submit-label="t('documents.savePdf')"
    :pending="save.isPending.value"
    @submit="save.mutate()"
  >
    <div class="grid gap-3" data-document-share>
      <p class="text-sm text-muted-foreground">{{ t('documents.shareHint') }}</p>
      <SwitchRow
        id="document-facsimile"
        v-model="facsimile"
        plain
        :label="t('documents.facsimile')"
        :hint="t('documents.facsimileHint')"
        data-document-facsimile
      />
    </div>
  </FormDialog>
</template>
