<script setup lang="ts">
// check-ui-ignore control-swap: each phase of the transfer has its own footer action
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useIntervalFn } from '@vueuse/core'
import { CheckCircle2, Smartphone } from 'lucide-vue-next'

import { errorCodeText } from '@/shared/lib/error-code-text'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Spinner } from '@/shared/ui/spinner'

import { useReceiveVault } from '../../model/use-receive-vault'
import { TransferCode } from '../TransferCode'
import { TransferProgress } from '../TransferProgress'

/**
 * `Receive from another device`: this device is visible nearby by its name for five minutes. The other device picks
 * it, this one accepts, then shows the code to type there; only then does the vault come.
 */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ received: [path: string] }>()
defineSlots<{ qr?(): unknown }>()
const { t, te } = useI18n()
const { view, phase, start, decide, stop } = useReceiveVault()

watch(
  open,
  (isOpen) => {
    if (isOpen) start.mutate()
    else stop()
  },
  { immediate: true },
)

const now = ref(Date.now())
useIntervalFn(() => {
  now.value = Date.now()
}, 1000)
const left = computed(() => {
  const expires = view.value?.expires_ms
  if (!expires) return ''
  const seconds = Math.max(0, Math.round((expires - now.value) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
const error = computed(() => (view.value?.error ? errorCodeText(view.value.error, t, te) : ''))
const waiting = computed(() => phase.value === 'waiting' || phase.value === 'idle')

function openVault() {
  const path = view.value?.saved_path
  open.value = false
  if (path) emit('received', path)
}
</script>

<template>
  <Dialog overlay="vault-receive" v-model:open="open" size="sheet" :title="t('transfer.receive.title')" :description="t('transfer.receive.description')">
    <div class="grid gap-4 py-2" data-transfer-receive :data-phase="phase">
      <!-- Mounted through every phase: leaving would close the window with the transfer in it. -->
      <div v-show="waiting" class="order-last" data-transfer-qr><slot name="qr" /></div>
      <template v-if="waiting">
        <div class="grid justify-items-center gap-2 text-center">
          <Smartphone class="size-8 text-muted-foreground" aria-hidden="true" />
          <p class="text-sm text-muted-foreground">{{ t('transfer.receive.visibleAs') }}</p>
          <p class="break-words text-3xl font-semibold" data-transfer-name>{{ view?.device_name || '…' }}</p>
          <p class="min-h-4 text-xs text-muted-foreground tabular-nums">{{ left ? t('transfer.receive.left', { time: left }) : '' }}</p>
        </div>
        <p class="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Spinner />
          {{ t('transfer.receive.waiting') }}
        </p>
        <p class="text-sm text-muted-foreground">{{ t('transfer.receive.howTo') }}</p>
        <p v-if="error" class="text-sm text-destructive" role="alert" data-transfer-error>{{ error }}</p>
      </template>

      <template v-else-if="phase === 'request'">
        <p class="text-center text-base" data-transfer-request>{{ t('transfer.receive.request', { name: view?.sender_name ?? '' }) }}</p>
        <p class="text-sm text-muted-foreground">{{ t('transfer.receive.requestHint') }}</p>
      </template>

      <template v-else-if="phase === 'code'">
        <p class="text-sm text-muted-foreground">{{ t('transfer.receive.codeHint', { name: view?.sender_name ?? '' }) }}</p>
        <TransferCode :code="view?.code ?? ''" />
        <p v-if="error" class="text-sm text-destructive" role="alert" data-transfer-error>{{ error }}</p>
      </template>

      <template v-else-if="phase === 'transferring'">
        <p class="text-sm">{{ t('transfer.receive.receiving', { name: view?.sender_name ?? '' }) }}</p>
        <TransferProgress :done="view?.done_bytes ?? 0" :total="view?.total_bytes ?? 0" />
      </template>

      <template v-else-if="phase === 'done'">
        <div class="grid justify-items-center gap-2 text-center">
          <CheckCircle2 class="size-8 text-success" aria-hidden="true" />
          <p class="text-base font-medium">{{ t('transfer.receive.done') }}</p>
          <p class="text-sm text-muted-foreground">{{ t('transfer.receive.doneHint') }}</p>
        </div>
      </template>

      <template v-else-if="phase === 'failed'">
        <p class="text-sm text-destructive" role="alert" data-transfer-error>{{ error }}</p>
      </template>
    </div>

    <template #footer>
      <template v-if="phase === 'request'">
        <Button :disabled="decide.isPending.value" :loading="decide.isPending.value" data-transfer-accept @click="decide.mutate(true)">
          {{ t('transfer.receive.accept') }}
        </Button>
        <Button variant="outline" :disabled="decide.isPending.value" data-transfer-decline @click="decide.mutate(false)">
          {{ t('transfer.receive.decline') }}
        </Button>
      </template>
      <Button v-else-if="phase === 'done'" data-transfer-open @click="openVault">{{ t('transfer.receive.open') }}</Button>
      <template v-else-if="phase === 'failed'">
        <Button data-transfer-again @click="start.mutate()">{{ t('transfer.receive.again') }}</Button>
        <Button variant="outline" @click="open = false">{{ t('actions.close') }}</Button>
      </template>
      <Button v-else variant="outline" data-transfer-cancel @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
