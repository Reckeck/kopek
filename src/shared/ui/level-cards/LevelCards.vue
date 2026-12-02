<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

/** The two interface levels as option cards side by side (a phone stacks them); the vault is told by the owner. */
const level = defineModel<UiLevel | null>({ required: true })
const props = defineProps<{ disabled?: boolean }>()
const { t } = useI18n()
const LEVELS: readonly UiLevel[] = ['simple', 'advanced']
</script>

<template>
  <ChoiceCards v-model="level" :label="t('levels.title')" :disabled="props.disabled" class="grid-cols-1 sm:grid-cols-2" data-level-cards>
    <ChoiceCard
      v-for="entry in LEVELS"
      :key="entry"
      :value="entry"
      variant="option"
      :title="t(`levels.${entry}.title`)"
      :description="t(`levels.${entry}.hint`)"
      :data-level-card="entry"
    />
  </ChoiceCards>
</template>
