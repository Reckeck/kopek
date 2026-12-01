<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { firstError, required, useFormValidation } from '@/shared/lib/form'
import { pinOk } from '@/shared/lib/vault-password'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog } from '@/shared/ui/dialog'
import { Label } from '@/shared/ui/label'
import { NewPasswordFields } from '@/shared/ui/new-password-fields'

import { useBackups } from '../../model/use-backups'
import { useSecurity } from '../../model/use-security'
import StrengthMeter from '../parts/StrengthMeter.vue'

/**
 * «Задать пароль» for a vault without one: the new password twice with its strength. The file (and its external copy)
 * is encrypted on the spot; the old copies made while it was plain can be deleted in the same step.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const security = useSecurity()
const backups = useBackups()

const password = ref('')
const repeat = ref('')
/** On by default: plain backups are the commonest leak after encryption is switched on. */
const deleteCopies = ref(true)
watch(open, (isOpen) => {
  if (!isOpen) return
  password.value = ''
  repeat.value = ''
  deleteCopies.value = true
})

const form = useFormValidation(
  () => ({
    password: firstError(required(password.value), pinOk(password.value) ? null : t('errors.PIN_FORMAT')),
    repeat: required(repeat.value) ?? (password.value === repeat.value ? null : t('settingsScreen.password.mismatch')),
  }),
  { resetOn: open },
)

function submit() {
  security.setPassword.mutate(
    { new_password: password.value, delete_plain_copies: deleteCopies.value },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('vaultPassword.setTitle')" size="sheet" plain overlay="settings-password-set">
    <form id="settings-password-set-form" class="grid gap-4" novalidate @submit.prevent="form.submit(submit, $event)">
      <NewPasswordFields
        id="settings-password-set"
        v-model:password="password"
        v-model:repeat="repeat"
        :label="t('vaultPassword.setNew')"
        :error="form.error('password')"
        :repeat-error="form.error('repeat')"
      />
      <StrengthMeter :password="password" />
      <p class="text-sm text-muted-foreground">
        {{ t(backups.link.data.value?.linked ? 'vaultPassword.setNote' : 'vaultPassword.setNoteNoCopy') }}
      </p>
      <div class="flex items-start gap-3">
        <Checkbox id="settings-password-set-delete" v-model="deleteCopies" class="mt-0.5" />
        <div class="grid gap-0.5">
          <Label for="settings-password-set-delete">
            {{ t('vaultPassword.deleteCopies') }}<template v-if="backups.list.value.length"> · {{ backups.list.value.length }}</template>
          </Label>
          <p class="text-xs text-muted-foreground">{{ t('vaultPassword.deleteCopiesHint') }}</p>
        </div>
      </div>
      <Button type="submit" size="lg" class="w-full" :loading="security.setPassword.isPending.value">
        {{ t('vaultPassword.setSubmit') }}
      </Button>
    </form>
  </Dialog>
</template>
