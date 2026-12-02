<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Send, Smartphone } from 'lucide-vue-next'

import { ScanQrToggle, ShowQr } from '@/features/pair-qr'
import { ReceiveVaultDialog, SendVaultDialog } from '@/features/vault-transfer'
import { useOpenReceivedVault } from '@/features/vault-unlock'
import { useVaultStore } from '@/shared/store/vault'
import { Button } from '@/shared/ui/button'

import { useQueryFlag } from '../../model/use-query-flag'
import SettingsCard from './SettingsCard.vue'

/**
 * «Передача хранилища» of «Синхронизация» (the pairing look, owner 2026-12-01): hand this vault to a new device, or
 * take another one from a device of yours. Both go over the home network; the sandbox keeps off it.
 */
const { t } = useI18n()
const vault = useVaultStore()
const sandbox = computed(() => vault.sandbox)
const sendOpen = ref(false)
const receiveOpen = ref(false)
/** Links and the tour open a sheet with `?send=1` / `?receive=1`. */
useQueryFlag('send', () => (sendOpen.value = true), () => !sandbox.value)
useQueryFlag('receive', () => (receiveOpen.value = true), () => !sandbox.value)
const { switchTo } = useOpenReceivedVault()
</script>

<template>
  <SettingsCard :title="t('transfer.section.title')" data-tour="sync-transfer" data-settings-transfer>
    <p v-if="sandbox" class="py-2 text-sm text-muted-foreground" data-transfer-sandbox>{{ t('errors.SANDBOX') }}</p>
    <div class="flex items-center gap-3 py-3">
      <div class="min-w-0 flex-1">
        <p class="text-base font-medium">{{ t('transfer.section.send') }}</p>
        <p class="text-sm text-muted-foreground">{{ t('transfer.section.sendHint') }}</p>
      </div>
      <Button size="sm" class="gap-1.5" :disabled="sandbox" data-transfer-send-open @click="sendOpen = true">
        <Send class="size-3.5" aria-hidden="true" />
        {{ t('transfer.section.sendButton') }}
      </Button>
    </div>
    <div class="flex items-center gap-3 py-3">
      <div class="min-w-0 flex-1">
        <p class="text-base font-medium">{{ t('transfer.section.receive') }}</p>
        <p class="text-sm text-muted-foreground">{{ t('transfer.section.receiveHint') }}</p>
      </div>
      <Button size="sm" variant="outline" class="gap-1.5" :disabled="sandbox" data-transfer-receive-open @click="receiveOpen = true">
        <Smartphone class="size-3.5" aria-hidden="true" />
        {{ t('transfer.section.receiveButton') }}
      </Button>
    </div>
    <SendVaultDialog v-model:open="sendOpen">
      <template #scan><ScanQrToggle purpose="transfer" :code-card="false" /></template>
    </SendVaultDialog>
    <ReceiveVaultDialog v-model:open="receiveOpen" @received="(path: string) => void switchTo(path)">
      <template #qr><ShowQr purpose="transfer" embedded /></template>
    </ReceiveVaultDialog>
  </SettingsCard>
</template>
