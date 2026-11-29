<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { useSecurity } from '../../model/use-security'

/** Turning the fingerprint entry on (board 394902, «Вход по отпечатку»): the password once, to bind it to the device. */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const security = useSecurity()
const password = ref('')
watch(open, (isOpen) => {
  if (isOpen) password.value = ''
})
const form = useFormValidation(() => ({ password: required(password.value) }), { resetOn: open })

function submit() {
  security.biometricOn.mutate(password.value, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t('settingsScreen.security.biometricConfirm')"
    :description="t('settingsScreen.security.biometricConfirmHint')"
    size="sheet"
    plain
    overlay="settings-biometric"
  >
    <form class="grid gap-4" novalidate @submit.prevent="form.submit(submit, $event)">
      <FormField for="settings-biometric-password" :label="t('auth.password')" required :error="form.error('password')">
        <!-- biome-ignore lint/a11y/noAutofocus: the sheet exists to type the password. -->
        <Input id="settings-biometric-password" v-model="password" type="password" autocomplete="current-password" autofocus />
      </FormField>
      <Button type="submit" size="lg" class="w-full" :loading="security.biometricOn.isPending.value">
        {{ t('settingsScreen.security.biometricConfirm') }}
      </Button>
    </form>
  </Dialog>
</template>
