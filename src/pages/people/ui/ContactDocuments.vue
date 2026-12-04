<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, FileText } from 'lucide-vue-next'

import { useDocuments } from '@/entities/document'
import { Card } from '@/shared/ui/card'
import { interactiveVariants } from '@/shared/ui/interactive'

/** «Документы» of a company (v3.6, T149): how many invoices, acts and contracts it has; the row opens them on /documents. */
const props = defineProps<{ contactId: string }>()
const { t } = useI18n()
const documents = useDocuments()
const count = computed(() => (documents.data.value ?? []).filter((doc) => doc.contact_id === props.contactId).length)
</script>

<template>
  <Card class="p-0" data-contact-documents data-tour="contact-documents">
    <RouterLink
      :to="{ name: 'documents', query: { contact: props.contactId } }"
      class="flex min-h-12 items-center gap-3 px-4 py-3" :class="interactiveVariants({ kind: 'row' })"
    >
      <FileText class="size-4 text-muted-foreground" />
      <span class="flex-1 font-medium">{{ t('documents.title') }}</span>
      <span class="text-sm text-muted-foreground tabular-nums">{{ count }}</span>
      <ChevronRight class="size-4 text-muted-foreground" />
    </RouterLink>
  </Card>
</template>
