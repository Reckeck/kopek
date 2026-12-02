<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

/**
 * «Pair with <name>?»: the device a scan named, with its short key so a look-alike is noticed. A vault
 * transfer also asks the vault password again, as it always did.
 */
const props = defineProps<{ target: PairTarget }>()
const emit = defineEmits<{ confirm: [password: string | null]; cancel: [] }>()

const { t } = useI18n()
const password = ref('')
const needsPassword = props.target.purpose === 'transfer'
const form = useFormValidation(() => ({ password: needsPassword ? required(password.value) : null }))

function submit(event: Event) {
  form.submit(() => emit('confirm', needsPassword ? password.value : null), event)
}
</script>

<template>
  <form class="flex flex-col gap-3" novalidate @submit.prevent="submit">
    <p class="text-center text-sm">
      {{ t(`pairQr.confirm.${target.purpose}`, { name: target.name ?? t('pairQr.confirm.unknown') }) }}
    </p>
    <p class="text-center text-sm tabular-nums text-muted-foreground">{{ t('pairQr.confirm.key', { key: target.short_key }) }}</p>
    <FormField v-if="needsPassword" for="pair-qr-password" :label="t('pairQr.confirm.password')" required :error="form.error('password')">
      <Input id="pair-qr-password" v-model="password" type="password" autocomplete="current-password" />
    </FormField>
    <div class="flex justify-center gap-2">
      <Button type="submit">{{ t('pairQr.confirm.continue') }}</Button>
      <Button type="button" variant="outline" @click="emit('cancel')">{{ t('actions.cancel') }}</Button>
    </div>
  </form>
</template>
