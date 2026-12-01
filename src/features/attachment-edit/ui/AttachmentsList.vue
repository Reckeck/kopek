<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useAttachments } from '../model/use-attachments'
import AttachmentItem from './AttachmentItem.vue'

/**
 * `Files and links · N` of an existing operation (the card, boards 438138 / 438825): each row opens its file or link,
 * and its «⋯» saves a copy, renames or deletes it. Nothing is drawn while the operation has none.
 */
const props = defineProps<{ owner: EntityRef }>()
const { t } = useI18n()
const store = useAttachments(() => props.owner)
const items = computed(() => store.list.data.value ?? [])
</script>

<template>
  <section v-if="items.length" class="grid gap-1 border-t pt-4" data-tour="tx-attachments" data-attachments>
    <h3 class="text-sm font-semibold">{{ t('attachments.titleCount', { count: items.length }) }}</h3>
    <AttachmentItem
      v-for="item in items"
      :key="item.id"
      :item="item"
      @open="store.open(item)"
      @save="store.saveAs.mutate(item)"
      @rename="(title) => store.rename.mutate({ id: item.id, title })"
      @remove="store.remove.mutate(item)"
    />
  </section>
</template>
