<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { pluralForm } from '@/shared/lib/format'
import { Dialog } from '@/shared/ui/dialog'

import { AUTOLOCK_MINUTES, AUTOLOCK_NEVER, AUTOLOCK_ON_HIDE } from '../../lib/autolock'
import { useSecurity } from '../../model/use-security'
import ChoiceList from '../parts/ChoiceList.vue'

/**
 * «Автоблокировка» (boards 395222, 1037783): after how long the vault closes by itself — at once on minimising, after
 * 1 minute or 5-60. «Никогда» is closed while the device holds exchange keys. A pick is saved at once and closes the
 * sheet. The app keeps 30 and 60 minutes the board drops, so a saved choice stays visible.
 */
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const security = useSecurity()

const choices = computed(() => [
  { value: AUTOLOCK_ON_HIDE, label: t('settingsScreen.autolock.onHide') },
  ...AUTOLOCK_MINUTES.map((minutes) => ({
    value: String(minutes),
    label: t(`settingsScreen.autolock.minutes.${pluralForm(minutes, locale.value)}`, { count: minutes }),
  })),
  {
    value: AUTOLOCK_NEVER,
    label: t('settingsScreen.autolock.never'),
    hint: security.keysHere.value ? t('settingsScreen.autolock.neverKeys') : undefined,
    disabled: security.keysHere.value,
  },
])
const value = computed({
  get: () => security.autolockValue.value,
  set: (choice: string) => {
    if (choice === security.autolockValue.value) return
    security.setAutolock.mutate(choice, { onSuccess: () => (open.value = false) })
  },
})
</script>

<template>
  <Dialog v-model:open="open" :title="t('settingsScreen.autolock.title')" size="sheet" plain overlay="settings-autolock">
    <div class="grid gap-3" data-settings-autolock>
      <ChoiceList v-model="value" name="autolock" :choices="choices" />
      <p class="text-xs text-muted-foreground">{{ t('settingsScreen.autolock.always') }}</p>
    </div>
  </Dialog>
</template>
