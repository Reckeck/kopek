<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useQueryFlag } from '../../model/use-query-flag'
import { useSecurity } from '../../model/use-security'
import RaiseDialog from '../sheets/RaiseDialog.vue'
import ChoiceList from './ChoiceList.vue'
import SettingsCard from './SettingsCard.vue'

/**
 * The three protection levels as one choice (boards 394902, 396344): the current one is picked; level 3 can be
 * reached from below by the move (board 395024); a level is never lowered and level 2 is set when the vault is made,
 * so those rows are shown but not picked. Rows under the levels (autolock, quick entry) come in the slot.
 */
defineProps<{ title: string }>()
const { t } = useI18n()
const security = useSecurity()
const raiseOpen = ref(false)
/** «Повысить ›» of the profile's vault card (Q18) lands here with `?raise=1`: the move opens once the level is known. */
useQueryFlag(
  'raise',
  () => (raiseOpen.value = security.level.value !== 'crypto'),
  () => security.level.value !== null,
)

const LEVELS = ['ledger', 'pin', 'crypto'] as const
const choices = computed(() =>
  LEVELS.map((level) => ({
    value: level,
    label: t(`settingsScreen.security.${level}`),
    hint: t(`settingsScreen.security.${level}Hint${level === 'pin' && security.biometric.value === 'unavailable' ? 'Unavailable' : ''}`),
    disabled: level !== security.level.value && level !== 'crypto',
  })),
)
const picked = computed({
  get: () => security.level.value ?? '',
  set: (level: string) => {
    if (level === 'crypto' && security.level.value !== 'crypto') raiseOpen.value = true
  },
})
</script>

<template>
  <SettingsCard :title="title" data-tour="settings-levels">
    <ChoiceList v-model="picked" name="security-level" :choices="choices" />
    <slot />
    <RaiseDialog v-model:open="raiseOpen" />
  </SettingsCard>
</template>
