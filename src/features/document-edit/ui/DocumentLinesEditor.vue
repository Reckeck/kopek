<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

import { type DraftLine, emptyLine } from '../lib/draft-input'

/** The table of a document: title, quantity and price per line; a line is added or removed in place. */
const lines = defineModel<DraftLine[]>({ required: true })
const { t } = useI18n()
const remove = (index: number) => {
  lines.value = lines.value.length > 1 ? lines.value.filter((_, at) => at !== index) : [emptyLine()]
}
</script>

<template>
  <div class="grid gap-3" data-document-lines>
    <div v-for="(line, index) in lines" :key="index" class="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2" :data-document-line="index">
      <Input
        v-model="line.title"
        class="col-span-3"
        data-document-line-title
        :placeholder="t('documents.lineTitlePlaceholder')"
        :aria-label="t('documents.lineTitlePlaceholder')"
      />
      <AmountInput v-model="line.quantity" :placeholder="t('documents.quantity')" :aria-label="t('documents.quantity')" data-document-line-quantity />
      <AmountInput v-model="line.price" :placeholder="t('documents.price')" :aria-label="t('documents.price')" data-document-line-price />
      <Button variant="ghost" size="icon" :aria-label="t('documents.removeLine')" @click="remove(index)"><X class="size-4" /></Button>
    </div>
    <Button variant="outline" class="w-fit" data-document-add-line @click="lines = [...lines, emptyLine()]">
      <Plus class="size-4" />{{ t('documents.addLine') }}
    </Button>
  </div>
</template>
