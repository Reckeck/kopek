<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleAlert, Trash2 } from 'lucide-vue-next'

import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useFormValidation } from '@/shared/lib/form'
import { useIsPhone } from '@/shared/lib/phone'

import { typedWordMatches } from './lib/typed-word'
import { useVaultDelete } from './model/use-vault-delete'

/**
 * «Удалить хранилище?» (boards 1041047 desktop, 398436 phone): the red warning, «Сначала сохранить копию в файл»
 * (on by default: the system save dialog opens first, and closing it stops the delete), and the word to type. The
 * board's password field is left out: the file deleted here is never the open vault, so checking a password would
 * mean decrypting another vault in full (and a PIN-level vault needs its device key) — the typed word guards it.
 */
const props = defineProps<{
  /** The history row to erase; `null` keeps the dialog closed. */
  recent: RecentVault | null
}>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const isPhone = useIsPhone()
const { erase, saveCopy } = useVaultDelete()

const name = computed(() => props.recent?.display_name || props.recent?.path || '')
const title = computed(() => t(isPhone.value ? 'vaultDelete.titleNamed' : 'vaultDelete.title', { name: name.value }))
const word = computed(() => t('vaultDelete.word'))
const typed = ref('')
const copyFirst = ref(true)
watch(open, (isOpen) => {
  if (!isOpen) return
  typed.value = ''
  copyFirst.value = true
})
const form = useFormValidation<'word'>(
  () => ({ word: typedWordMatches(typed.value, word.value) ? null : t('vaultDelete.wordWrong', { word: word.value }) }),
  { resetOn: open },
)
const pending = computed(() => saveCopy.isPending.value || erase.isPending.value)

async function remove() {
  const path = props.recent?.path
  if (!path) return
  // The copy first: a closed save dialog (`null`) or a failed copy keeps the vault.
  if (copyFirst.value && !(await saveCopy.mutateAsync(path).catch(() => null))) return
  erase.mutate(path, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog overlay="vault-delete" v-model:open="open" :title="title" size="sheet">
    <form id="vault-delete-form" class="grid gap-3" @submit.prevent="form.submit(remove, $event)">
      <Alert variant="destructive" data-vault-delete-warning>
        <CircleAlert />
        <AlertDescription>{{ t('vaultDelete.warning') }}</AlertDescription>
      </Alert>
      <div class="flex items-center justify-between gap-3 border-b border-border pb-3">
        <Label for="vault-delete-copy" class="text-base font-medium">{{ t('vaultDelete.copyFirstFile') }}</Label>
        <Checkbox id="vault-delete-copy" v-model="copyFirst" data-vault-copy-first />
      </div>
      <FormField for="vault-delete-word" :label="t('vaultDelete.typeWord', { word })" required :error="form.error('word')">
        <Input
          id="vault-delete-word"
          v-model="typed"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          :aria-invalid="Boolean(form.error('word'))"
          data-vault-delete-word
        />
      </FormField>
    </form>

    <template #footer>
      <Button variant="destructive" type="submit" form="vault-delete-form" :loading="pending" data-vault-erase>
        <Trash2 class="size-4" />
        {{ t('actions.delete') }}
      </Button>
      <Button variant="outline" @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
