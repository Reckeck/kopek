<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Smartphone } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { ListRow } from '@/shared/ui/list-row'

import { useSyncScreen } from '../../model/use-sync-screen'

/**
 * «Новое устройство» (board 396128): how to bring the other device in, then the devices with this vault found on the
 * network, each with «Сопрячь». The six-digit code appears on both screens once pairing starts (the shell's dialog).
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const sync = useSyncScreen()
</script>

<template>
  <Dialog v-model:open="open" :title="t('settingsScreen.addDevice.title')" size="sheet" plain overlay="settings-add-device">
    <div class="grid gap-4" data-settings-add-device>
      <p class="text-center text-sm text-muted-foreground">{{ t('settingsScreen.addDevice.lead') }}</p>
      <Button v-if="!sync.enabled.value" size="lg" class="w-full" @click="sync.actions.settings.mutate({ enabled: true })">
        {{ t('settingsScreen.addDevice.turnOn') }}
      </Button>
      <div v-else-if="sync.offers.value.length" class="flex flex-col divide-y divide-border">
        <ListRow v-for="offer in sync.offers.value" :key="offer.session_id" :icon="Smartphone" :title="offer.name" size="withControl">
          <template #value>
            <Button size="sm" :loading="sync.actions.pair.isPending.value" @click="sync.actions.pair.mutate(offer.session_id, { onSuccess: () => (open = false) })">
              {{ t('settingsScreen.addDevice.pair') }}
            </Button>
          </template>
        </ListRow>
      </div>
      <p v-else class="py-6 text-center text-sm text-muted-foreground">{{ t('settingsScreen.addDevice.searching') }}</p>
    </div>
  </Dialog>
</template>
