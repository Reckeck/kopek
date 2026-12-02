<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ScanLine } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { useCameraPort } from '../../model/camera-port'
import { ScanQr } from '../ScanQr'

/**
 * «Сканировать QR» beside another way in (a list of devices): shown only where the device has a camera. The scan
 * asks what its purpose needs (a transfer: the vault password) in its own confirmation.
 */
const props = defineProps<{ purpose: PairQrPurpose; codeCard?: boolean }>()
const { t } = useI18n()
const camera = useCameraPort()
const scanning = ref(false)
</script>

<template>
  <div v-if="camera.available" class="mt-4 grid gap-3" data-transfer-scan>
    <Button v-if="!scanning" type="button" variant="outline" class="gap-2 justify-self-start" data-transfer-scan-open @click="scanning = true">
      <ScanLine class="size-4" aria-hidden="true" />
      {{ t('pairQr.scan.open') }}
    </Button>
    <template v-else>
      <ScanQr :purpose="props.purpose" :code-card="props.codeCard" @connected="scanning = false" />
      <Button type="button" variant="ghost" class="justify-self-center" @click="scanning = false">{{ t('pairQr.scan.close') }}</Button>
    </template>
  </div>
</template>
