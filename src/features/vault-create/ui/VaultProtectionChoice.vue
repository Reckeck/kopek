<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

const withPassword = defineModel<boolean>({ required: true })

const { t } = useI18n()

const OPTIONS = [
  { value: 'password', title: 'vaultCreate.withPassword', hint: 'vaultCreate.withPasswordHint' },
  { value: 'plain', title: 'vaultCreate.plain', hint: 'vaultCreate.plainHint' },
] as const
const choice = computed({
  get: () => (withPassword.value ? 'password' : 'plain'),
  set: (value: string | null) => {
    withPassword.value = value !== 'plain'
  },
})
</script>

<template>
  <fieldset class="grid gap-1.5">
    <legend class="mb-1 text-sm font-medium">{{ t('vaultCreate.protection') }}</legend>
    <ChoiceCards v-model="choice" stacked :label="t('vaultCreate.protection')">
      <ChoiceCard
        v-for="entry in OPTIONS"
        :id="`vault-protection-${entry.value}`"
        :key="entry.value"
        :value="entry.value"
        variant="option"
        :title="t(entry.title)"
        :description="t(entry.hint)"
      />
    </ChoiceCards>
  </fieldset>
</template>
