<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { CryptoWipeDialog } from '@/features/crypto-wipe'
import { Button } from '@/shared/ui/button'

import SettingsCard from './SettingsCard.vue'

/**
 * «Стереть крипто-модуль» (Settings › «Источники данных»): what a wipe removes and what stays, and the button that
 * opens its confirmation (the numbers, the backup it takes first, the word to type).
 */
const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <SettingsCard :title="t('cryptoTrack.wipe.title')" data-settings-crypto-wipe data-tour="crypto-wipe">
    <div class="grid gap-2 py-3 text-sm text-muted-foreground">
      <p>{{ t('cryptoTrack.wipeEntry.removes') }}</p>
      <p>{{ t('cryptoTrack.wipeEntry.stays') }}</p>
      <p>{{ t('cryptoTrack.wipeEntry.level') }}</p>
      <div>
        <Button variant="destructive" data-crypto-wipe-open @click="open = true">{{ t('cryptoTrack.wipeEntry.action') }}</Button>
      </div>
    </div>
    <CryptoWipeDialog v-model:open="open" />
  </SettingsCard>
</template>
