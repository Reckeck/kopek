<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { parseError } from '@/shared/api/ipc'
import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { useBackups } from '../../model/use-backups'
import { useSecurity } from '../../model/use-security'

/**
 * «Убрать пароль»: the current password proves the owner, the warning says what becomes readable. A vault with an
 * external copy also needs the consent that the copy loses its password (`external_copy_too`). A wrong current
 * password is said under its field.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const security = useSecurity()
const backups = useBackups()

/** Name of the external copy, `null` when the vault has none. */
const copyName = computed(() => {
  const link = backups.link.data.value
  return link?.linked ? (link.display_name ?? '') : null
})

const current = ref('')
const copyAgreed = ref(false)
const wrong = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  current.value = ''
  copyAgreed.value = false
  wrong.value = false
})
watch(current, () => (wrong.value = false))

const form = useFormValidation(
  () => ({
    current: required(current.value),
    copy: copyName.value !== null && !copyAgreed.value ? t('vaultPassword.removeCopyAgreeError') : null,
  }),
  { resetOn: open },
)
const currentError = computed(() => form.error('current') ?? (wrong.value ? t('auth.wrongPassword') : undefined))

function submit() {
  security.removePassword.mutate(
    { current_password: current.value, external_copy_too: copyName.value !== null && copyAgreed.value },
    {
      onSuccess: () => (open.value = false),
      onError: (error) => (wrong.value = parseError(error).code === 'SECRET'),
    },
  )
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('vaultPassword.removeTitle')" size="sheet" plain overlay="settings-password-remove">
    <form id="settings-password-remove-form" class="grid gap-4" novalidate @submit.prevent="form.submit(submit, $event)">
      <FormField for="settings-password-remove-current" :label="t('vaultPassword.removeCurrent')" required :error="currentError">
        <!-- biome-ignore lint/a11y/noAutofocus: the password is the only thing to type here. -->
        <Input id="settings-password-remove-current" v-model="current" type="password" autocomplete="current-password" autofocus />
      </FormField>
      <p class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm" data-remove-warning>
        {{ copyName !== null ? t('vaultPassword.removeWarnCopy', { name: copyName }) : t('vaultPassword.removeWarn') }}
      </p>
      <div v-if="copyName !== null" class="grid gap-1.5">
        <div class="flex items-start gap-3">
          <Checkbox id="settings-password-remove-copy" v-model="copyAgreed" class="mt-0.5" :aria-invalid="!!form.error('copy')" />
          <div class="grid gap-0.5">
            <Label for="settings-password-remove-copy">{{ t('vaultPassword.removeCopyAgree') }}</Label>
            <p class="text-xs text-muted-foreground">{{ t('vaultPassword.removeCopyAgreeHint') }}</p>
          </div>
        </div>
        <p v-if="form.error('copy')" class="text-xs text-destructive">{{ form.error('copy') }}</p>
      </div>
      <p class="text-sm text-muted-foreground">{{ t('vaultPassword.removeBackups') }}</p>
      <Button type="submit" variant="destructive" size="lg" class="w-full" :loading="security.removePassword.isPending.value">
        {{ t('vaultPassword.removeSubmit') }}
      </Button>
    </form>
  </Dialog>
</template>
