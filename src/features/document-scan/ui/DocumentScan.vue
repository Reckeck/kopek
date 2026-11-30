<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Paperclip, Upload } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { useAddDocumentScan, useDocumentFiles } from '../model/use-document-scan'

/** The signed paper back as a scan (v3.5 «Act — signed»): the document's files and «Загрузить подписанный скан». */
const props = defineProps<{ documentId: string }>()
const { t } = useI18n()
const files = useDocumentFiles(() => props.documentId)
const add = useAddDocumentScan(() => props.documentId)
const input = ref<HTMLInputElement | null>(null)
function picked(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) add.mutate(file)
  if (input.value) input.value.value = ''
}
</script>

<template>
  <Card class="grid gap-3 p-4" data-document-scan>
    <p class="text-sm font-medium text-muted-foreground">{{ t('documents.files') }}</p>
    <ul v-if="files.data.value?.length" class="grid gap-1 text-sm">
      <li v-for="file in files.data.value" :key="file.id" class="flex items-center gap-2" :data-document-file="file.id">
        <Paperclip class="size-4 text-muted-foreground" /><span class="truncate">{{ file.title }}</span>
      </li>
    </ul>
    <input ref="input" type="file" accept="application/pdf,image/*" class="hidden" data-document-scan-input @change="picked" />
    <Button variant="outline" class="w-fit" :loading="add.isPending.value" data-document-scan-add data-tour="document-scan" @click="input?.click()">
      <Upload class="size-4" />{{ t('documents.addScan') }}
    </Button>
  </Card>
</template>
