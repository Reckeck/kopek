<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { PairDevice } from '@/features/pair-qr'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { useSyncScreen } from '../../model/use-sync-screen'

/**
 * «Добавить устройство»: turn sync on if it is off, then the choice of the pairing flow (show a code here, or connect
 * to the other device by QR or code). The old compare-both-screens dialog stays only for a device that knocks on its
 * own (the banner of the shell).
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const sync = useSyncScreen()
</script>

<template>
  <Dialog v-model:open="open" :title="t('pairQr.add.title')" size="sheet" plain overlay="settings-add-device">
    <div class="grid gap-4" data-settings-add-device>
      <Button v-if="!sync.enabled.value" size="lg" class="w-full" @click="sync.actions.settings.mutate({ enabled: true })">
        {{ t('settingsScreen.addDevice.turnOn') }}
      </Button>
      <PairDevice v-else-if="open" purpose="sync" @paired="open = false" @close="open = false" />
    </div>
  </Dialog>
</template>
