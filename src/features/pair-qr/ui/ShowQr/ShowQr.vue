<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertCircle, CheckCircle2, Hourglass } from 'lucide-vue-next'

import { errorCodeText } from '@/shared/lib/error-code-text'
import { setSecureScreen } from '@/shared/lib/secure-screen'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Spinner } from '@/shared/ui/spinner'

import { groupPairCode, svgDataUrl } from '../../lib/pair-code'
import { attemptsLeft } from '../../model/show-machine'
import { useShowQr } from '../../model/use-show-qr'

/**
 * The device being joined: a QR and, under it, the six digits that do the same thing typed on the other
 * device. Only a way in — the other device's checks decide. No copy button: the code is read, not pasted.
 */
/** `embedded`: the host dialog has its own Cancel. */
const props = defineProps<{ purpose: PairQrPurpose; embedded?: boolean }>()
const emit = defineEmits<{ cancel: []; done: [] }>()

const { t, te } = useI18n()
const show = useShowQr(props.purpose, () => emit('done'))
const { state, view, wrong, left } = show

onMounted(() => {
  void setSecureScreen(true)
  void show.start()
})
onBeforeUnmount(() => void setSecureScreen(false))

async function cancel() {
  await show.cancel()
  emit('cancel')
}
</script>

<template>
  <section class="flex flex-col items-center gap-4 text-center" data-tour="pair-qr-show" :aria-label="t('pairQr.show.title')">
    <div v-if="state.kind === 'preparing'" class="flex min-h-64 flex-col items-center justify-center gap-3">
      <Spinner class="size-6" />
      <p class="text-sm text-muted-foreground">{{ t('pairQr.show.preparing') }}</p>
    </div>

    <template v-else-if="view && state.kind === 'showing'">
      <img
        :src="svgDataUrl(view.payload_svg)"
        :alt="t('pairQr.show.qrAlt')"
        class="size-56 rounded-lg border border-strong bg-white p-2 md:size-64"
      >
      <p class="text-sm text-muted-foreground">{{ t('pairQr.show.device', { name: view.name, key: view.short_key }) }}</p>
      <div v-if="view.code" class="flex flex-col items-center gap-1" data-tour="pair-qr-code">
        <p class="text-sm text-muted-foreground">{{ t('pairQr.show.orType') }}</p>
        <p class="text-4xl font-semibold tracking-[0.2em] tabular-nums" aria-live="polite">{{ groupPairCode(view.code) }}</p>
      </div>
      <p v-if="wrong" class="text-sm text-destructive" role="alert" data-pair-wrong>
        {{ t('pairQr.show.wrong', { left: attemptsLeft(wrong) }) }}
      </p>
      <p v-if="left" class="text-xs text-muted-foreground">{{ t('pairQr.show.left', { time: left }) }}</p>
    </template>

    <template v-else-if="state.kind === 'done'">
      <CheckCircle2 class="size-8 text-success" aria-hidden="true" />
      <p class="text-sm">{{ t('pairQr.show.done') }}</p>
    </template>

    <div v-else-if="state.kind === 'peer-connected'" class="flex min-h-48 flex-col items-center justify-center gap-3">
      <Spinner class="size-6" />
      <p class="text-sm">{{ t('pairQr.show.connecting') }}</p>
    </div>

    <Alert v-else-if="state.kind === 'expired'" variant="warning">
      <Hourglass aria-hidden="true" />
      <AlertDescription>{{ t('pairQr.show.expired') }}</AlertDescription>
    </Alert>

    <Alert v-else-if="state.kind === 'failed'" variant="destructive" role="alert">
      <AlertCircle aria-hidden="true" />
      <AlertDescription>{{ errorCodeText(state.code, t, te) }}</AlertDescription>
    </Alert>

    <div class="flex w-full justify-center gap-2">
      <Button v-if="state.kind === 'expired' || state.kind === 'failed'" @click="show.start">{{ t('pairQr.show.again') }}</Button>
      <Button v-if="!embedded" variant="outline" @click="cancel">{{ t('actions.cancel') }}</Button>
    </div>
  </section>
</template>
