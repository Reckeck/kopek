<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Camera, Hash } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

import { useJoinFlow } from '../../model/use-join-flow'
import CodeEntry from './CodeEntry.vue'
import ScanQrAsk from './ScanQrAsk.vue'
import ScanQrCamera from './ScanQrCamera.vue'
import ScanQrConfirm from './ScanQrConfirm.vue'
import ScanQrStatus from './ScanQrStatus.vue'

/**
 * The joining device: one block with two ways in, «QR» (scan) and «Код» (type). Both lead to the same
 * connect and the same checks — the QR only enters the code for the user.
 */
const props = defineProps<{ purpose: PairQrPurpose }>()
const emit = defineEmits<{ connected: [] }>()

const { t } = useI18n()
const flow = useJoinFlow(props.purpose, () => emit('connected'))
const { state } = flow

function pick(value: string | null) {
  if (value === 'qr') flow.send({ type: 'pick-qr' })
  if (value === 'code') flow.send({ type: 'use-code' })
}
</script>

<template>
  <section class="flex flex-col gap-4" data-tour="pair-qr-join" :aria-label="t('pairQr.join.title')">
    <ChoiceCards :model-value="flow.mode.value" :label="t('pairQr.join.title')" @update:model-value="pick">
      <ChoiceCard
        value="qr"
        :icon="Camera"
        :title="t('pairQr.join.qrTitle')"
        :description="t('pairQr.join.qrText')"
        :disabled="!flow.cameraAvailable"
        :disabled-reason="t('pairQr.join.noCamera')"
      />
      <ChoiceCard value="code" :icon="Hash" :title="t('pairQr.join.codeTitle')" :description="t('pairQr.join.codeText')" />
    </ChoiceCards>

    <ScanQrAsk v-if="state.kind === 'ask' || state.kind === 'denied' || state.kind === 'permanent'" :kind="state.kind" @allow="flow.allow" />
    <ScanQrCamera v-else-if="state.kind === 'scanning'" @cancel="flow.send({ type: 'cancel' })" />
    <ScanQrConfirm
      v-else-if="state.kind === 'confirm-target'"
      :target="state.target"
      @confirm="flow.connect"
      @cancel="flow.send({ type: 'cancel' })"
    />
    <CodeEntry v-else-if="state.kind === 'code'" @submit="flow.submitCode" />
    <ScanQrStatus v-else-if="state.kind === 'connecting' || state.kind === 'rejected'" :state="state" @retry="flow.retry" />

    <Button
      v-if="flow.mode.value === 'qr'"
      variant="link"
      class="self-center"
      @click="flow.send({ type: 'use-code' })"
    >
      {{ t('pairQr.scan.typeInstead') }}
    </Button>
  </section>
</template>
