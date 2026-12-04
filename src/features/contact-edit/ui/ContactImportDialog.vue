<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Upload } from 'lucide-vue-next'

import { useContacts } from '@/shared/api/queries'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'

import { type ImportedContact, newOnes, parseContacts } from '../lib/contact-import'
import { useContactImport } from '../model/use-contact-import'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Импорт контактов» (T149): a vCard (`.vcf`, a phone's address book) or a CSV with a header row; the new names are
 * listed before anything is saved, those already in the contacts are left out.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const contacts = useContacts()
const input = ref<HTMLInputElement | null>(null)
const picked = ref<ImportedContact[] | null>(null)
const fileName = ref('')
const error = ref('')
watch(open, (isOpen) => {
  if (!isOpen) return
  picked.value = null
  fileName.value = ''
  error.value = ''
})
const fresh = computed(() => newOnes(picked.value ?? [], contacts.data.value ?? []))
const run = useContactImport(() => {
  open.value = false
})
async function read(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (input.value) input.value.value = ''
  if (!file) return
  fileName.value = file.name
  picked.value = parseContacts(await file.text())
  error.value = picked.value.length ? '' : t('contactImport.nothing')
}
function submit() {
  if (!fresh.value.length) {
    error.value = t(picked.value ? 'contactImport.allThere' : 'contactImport.pickFile')
    return
  }
  run.mutate(fresh.value)
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="contact-import"
    :title="t('contactImport.title')"
    size="sm"
    form-id="contact-import-form"
    :submit-label="fresh.length ? t('contactImport.submit', { count: fresh.length }) : t('contactImport.submitEmpty')"
    :pending="run.isPending.value"
    @submit="submit"
  >
    <div class="grid gap-3" data-contact-import>
      <p class="text-sm text-muted-foreground">{{ t('contactImport.hint') }}</p>
      <input ref="input" type="file" accept=".vcf,.csv,text/vcard,text/csv" class="hidden" data-contact-import-input @change="read" />
      <Button variant="outline" class="w-fit" data-contact-import-pick @click="input?.click()">
        <Upload class="size-4" />{{ fileName || t('contactImport.pickFile') }}
      </Button>
      <Scroller v-if="fresh.length" class="grid max-h-60 gap-1 text-sm" data-contact-import-list>
        <li v-for="contact in fresh" :key="contact.name" class="flex justify-between gap-3">
          <span class="truncate">{{ contact.name }}</span>
          <span class="shrink-0 text-muted-foreground">{{ t(contact.company ? 'contactImport.company' : 'contactImport.person') }}</span>
        </li>
      </Scroller>
      <p v-if="error" class="text-sm text-destructive" role="alert" data-contact-import-error>{{ error }}</p>
    </div>
  </FormDialog>
</template>
