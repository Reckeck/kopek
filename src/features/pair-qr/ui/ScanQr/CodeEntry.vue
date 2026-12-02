<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { PAIR_CODE_LENGTH, pairCodeError } from '../../lib/pair-code'

/** The six digits shown on the other device. Checked when the button is pressed, the message goes under the field. */
const emit = defineEmits<{ submit: [code: string] }>()
const { t } = useI18n()
const code = ref('')
const form = useFormValidation(() => ({ code: pairCodeError(code.value) }))

function submit(event: Event) {
  form.submit(() => emit('submit', code.value.trim()), event)
}
</script>

<template>
  <form class="flex flex-col gap-3" novalidate data-tour="pair-qr-code-entry" @submit.prevent="submit">
    <FormField for="pair-qr-code" :label="t('pairQr.code.label')" required :error="form.error('code')" :hint="t('pairQr.code.hint')">
      <Input
        id="pair-qr-code"
        v-model="code"
        inputmode="numeric"
        autocomplete="one-time-code"
        :maxlength="PAIR_CODE_LENGTH"
        class="text-center text-2xl tracking-[0.3em] tabular-nums"
      />
    </FormField>
    <Button type="submit" class="self-center">{{ t('pairQr.code.connect') }}</Button>
  </form>
</template>
