<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { useSecurity } from '../../model/use-security'
import StrengthMeter from '../parts/StrengthMeter.vue'

/**
 * «Сменить пароль» (board 395406): the current one, the new one with its strength, the new one again, then the
 * button. The vault is re-encrypted on the spot; a wrong current password is said under its field.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const security = useSecurity()

const current = ref('')
const next = ref('')
const repeat = ref('')
watch(open, (isOpen) => {
  if (!isOpen) return
  current.value = ''
  next.value = ''
  repeat.value = ''
})

const form = useFormValidation(
  () => ({
    current: required(current.value),
    next: required(next.value) ?? (next.value === current.value ? t('settingsScreen.password.same') : null),
    repeat: required(repeat.value) ?? (repeat.value !== next.value ? t('settingsScreen.password.mismatch') : null),
  }),
  { resetOn: open },
)

function submit() {
  security.changePassword.mutate(
    { current_password: current.value, new_password: next.value },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('settingsScreen.password.submit')" size="sheet" plain overlay="settings-password">
    <form id="settings-password-form" class="grid gap-4" novalidate @submit.prevent="form.submit(submit, $event)">
      <FormField for="settings-password-current" :label="t('settingsScreen.password.current')" required :error="form.error('current')">
        <!-- biome-ignore lint/a11y/noAutofocus: the sheet exists to type the passwords. -->
        <Input id="settings-password-current" v-model="current" type="password" autocomplete="current-password" autofocus />
      </FormField>
      <FormField for="settings-password-new" :label="t('settingsScreen.password.new')" required :error="form.error('next')">
        <Input id="settings-password-new" v-model="next" type="password" autocomplete="new-password" />
        <StrengthMeter :password="next" />
      </FormField>
      <FormField for="settings-password-repeat" :label="t('settingsScreen.password.repeat')" required :error="form.error('repeat')">
        <Input id="settings-password-repeat" v-model="repeat" type="password" autocomplete="new-password" />
      </FormField>
      <Button type="submit" size="lg" class="w-full" :loading="security.changePassword.isPending.value">
        {{ t('settingsScreen.password.submit') }}
      </Button>
    </form>
  </Dialog>
</template>
