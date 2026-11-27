<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'

import { DuplicateDialog } from '@/features/contact-edit'
import { useContactDuplicates } from '@/shared/api/contact-queries'
import { useContacts } from '@/shared/api/queries'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

/**
 * «Похоже на ООО «Ромашка»» on a contact that looks like another one (board 861555): a warning with «Сравнить», which
 * opens the two side by side with «Это разные». Nothing shows for a contact without a look-alike.
 */
const props = defineProps<{ contactId: string }>()
const { t } = useI18n()
const duplicates = useContactDuplicates()
const contacts = useContacts()
const open = ref(false)
const pair = computed(() => {
  const found = (duplicates.data.value ?? []).find((entry) => entry.contact_id === props.contactId || entry.other_id === props.contactId)
  if (!found) return null
  const byId = (id: string) => (contacts.data.value ?? []).find((contact) => contact.id === id) ?? null
  const otherId = found.contact_id === props.contactId ? found.other_id : found.contact_id
  const self = byId(props.contactId)
  const other = byId(otherId)
  return self && other ? { self, other } : null
})
</script>

<template>
  <Alert v-if="pair" variant="warning" class="flex items-center gap-3" data-contact-duplicate-notice>
    <TriangleAlert class="size-4 shrink-0" />
    <AlertDescription class="min-w-0 flex-1 truncate">{{ t('contactDuplicates.title', { name: pair.other.name }) }}</AlertDescription>
    <Button variant="outline" size="sm" class="shrink-0 bg-card text-foreground" data-contact-duplicate-compare @click="open = true">
      {{ t('contactDuplicates.compare') }}
    </Button>
    <DuplicateDialog v-model:open="open" :contact="pair.self" :other="pair.other" />
  </Alert>
</template>
