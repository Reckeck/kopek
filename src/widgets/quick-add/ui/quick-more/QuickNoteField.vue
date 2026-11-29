<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

/** The operation's note inside «Ещё» (owner, 27.11: the form's row keeps only the date and «Ещё»). */
const note = defineModel<string>({ default: '' })
const { t } = useI18n()
</script>

<template>
  <FormField for="quick-note" :label="t('quickAdd.note')">
    <Input id="quick-note" v-model="note" :placeholder="t('quickAdd.notePlaceholder')" maxlength="500" autocomplete="off" />
  </FormField>
</template>
