<script setup lang="ts">
import { onMounted, watch } from 'vue'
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
/** `codeCard: false` (a vault-transfer sender types its code in its own step): no choice, straight to the QR. */
const props = withDefaults(defineProps<{ purpose: PairQrPurpose; codeCard?: boolean }>(), { codeCard: true })
const emit = defineEmits<{ connected: [] }>()

const { t } = useI18n()
const flow = useJoinFlow(props.purpose, () => emit('connected'))
const { state } = flow

/** With one way in there is nothing to choose: Cancel in the camera returns to its question, not to an empty block. */
const skipChoice = () => {
  if (!props.codeCard && state.value.kind === 'choose') flow.send({ type: 'pick-qr' })
}
onMounted(skipChoice)
watch(() => state.value.kind, skipChoice)

function pick(value: string | null) {
  if (value === 'qr') flow.send({ type: 'pick-qr' })
  if (value === 'code') flow.send({ type: 'use-code' })
}
</script>

<template>
  <section class="flex flex-col gap-4" data-tour="pair-qr-join" :aria-label="t('pairQr.join.title')">
    <ChoiceCards v-if="codeCard" :model-value="flow.mode.value" :label="t('pairQr.join.title')" @update:model-value="pick">
      <ChoiceCard
        value="qr"
        data-pair-qr
        :icon="Camera"
        :title="t('pairQr.join.qrTitle')"
        :description="t('pairQr.join.qrText')"
        :disabled="!flow.cameraAvailable"
        :disabled-reason="t('pairQr.join.noCamera')"
      />
      <ChoiceCard value="code" data-pair-code :icon="Hash" :title="t('pairQr.join.codeTitle')" :description="t('pairQr.join.codeText')" />
    </ChoiceCards>

    <ScanQrAsk
      v-if="state.kind === 'ask' || state.kind === 'denied' || state.kind === 'permanent'"
      :kind="state.kind"
      :code-card="codeCard"
      @allow="flow.allow"
      @settings="flow.openSettings"
    />
    <ScanQrCamera
      v-else-if="state.kind === 'scanning'"
      :code-card="codeCard"
      @cancel="flow.send({ type: 'cancel' })"
      @code="flow.send({ type: 'use-code' })"
    />
    <ScanQrConfirm
      v-else-if="state.kind === 'confirm-target'"
      :target="state.target"
      @confirm="flow.connect"
      @cancel="flow.send({ type: 'cancel' })"
    />
    <CodeEntry v-else-if="state.kind === 'code'" @submit="flow.submitCode" />
    <ScanQrStatus v-else-if="state.kind === 'connecting' || state.kind === 'rejected'" :state="state" @retry="flow.retry" />

    <Button
      v-if="codeCard && flow.mode.value === 'qr' && state.kind !== 'scanning'"
      variant="link"
      class="self-center"
      @click="flow.send({ type: 'use-code' })"
    >
      {{ t('pairQr.scan.typeInstead') }}
    </Button>
  </section>
</template>
