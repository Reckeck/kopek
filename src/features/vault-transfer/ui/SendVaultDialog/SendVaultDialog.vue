<script setup lang="ts">
// check-ui-ignore control-swap: each phase of the transfer has its own footer action
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCircle2 } from 'lucide-vue-next'

import { useVaultStore } from '@/shared/store/vault'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Spinner } from '@/shared/ui/spinner'

import { useSendVault } from '../../model/use-send-vault'
import { TransferProgress } from '../TransferProgress'
import SendVaultCode from './SendVaultCode.vue'
import SendVaultPick from './SendVaultPick.vue'
import { errorCodeText } from '@/shared/lib/error-code-text'

/**
 * `Send to a new device`: pick the device waiting nearby, type the
 * vault password again, then the code its screen shows. Every transfer is
 * recorded and announced on all linked devices.
 */
const open = defineModel<boolean>('open', { required: true })
defineSlots<{ 'code-alternatives'?(): unknown; scan?(): unknown }>()
const { t, te } = useI18n()
const vault = useVaultStore()
// A vault without a password: nothing to type again (the status says, not the form).
const encrypted = computed(() => vault.status?.encrypted ?? true)
const { nearby, view, phase, browse, close, send, sendCode } = useSendVault()

watch(
  open,
  (isOpen) => {
    if (isOpen) void browse()
    else {
      close()
      send.reset()
    }
  },
  { immediate: true },
)

const error = computed(() => (view.value?.error ? errorCodeText(view.value.error, t, te) : ''))

function retry() {
  close()
  send.reset()
  void browse()
}
</script>

<template>
  <Dialog overlay="vault-send" v-model:open="open" size="sheet" :title="t('transfer.send.title')" :description="t('transfer.send.description')">
    <div class="py-2" data-transfer-send :data-phase="phase">
      <SendVaultPick
        v-if="phase === 'idle'"
        :nearby="nearby"
        :pending="send.isPending.value"
        :failure="send.error.value"
        :encrypted="encrypted"
        @submit="send.mutate"
      />
      <slot v-if="phase === 'idle'" name="scan" />

      <div v-else-if="phase === 'waiting'" class="flex items-center gap-3 text-sm" data-transfer-send-waiting>
        <Spinner />
        {{ t('transfer.send.waiting', { name: view?.device_name ?? '' }) }}
      </div>

      <SendVaultCode
        v-else-if="phase === 'code' && view"
        :view="view"
        :failure="sendCode.error.value"
        @submit="sendCode.mutate"
        @edit="sendCode.reset()"
      >
        <template #alternatives><slot name="code-alternatives" /></template>
      </SendVaultCode>

      <div v-else-if="phase === 'transferring'" class="grid gap-3">
        <p class="text-sm">{{ t('transfer.send.sending', { name: view?.device_name ?? '' }) }}</p>
        <TransferProgress :done="view?.done_bytes ?? 0" :total="view?.total_bytes ?? 0" />
      </div>

      <div v-else-if="phase === 'done'" class="grid justify-items-center gap-2 text-center">
        <CheckCircle2 class="size-8 text-success" />
        <p class="text-base font-medium">{{ t('transfer.send.done', { name: view?.device_name ?? '' }) }}</p>
        <p class="text-sm text-muted-foreground">{{ t('transfer.send.doneHint') }}</p>
      </div>

      <p v-else-if="phase === 'failed'" class="text-sm text-destructive" role="alert" data-transfer-error>{{ error }}</p>
    </div>

    <template #footer>
      <Button v-if="phase === 'idle'" type="submit" form="transfer-send-form" data-transfer-submit :disabled="send.isPending.value" :loading="send.isPending.value">
        {{ t('transfer.send.submit') }}
      </Button>
      <Button v-else-if="phase === 'code'" type="submit" form="transfer-code-form" data-transfer-confirm :disabled="sendCode.isPending.value" :loading="sendCode.isPending.value">
        {{ t('transfer.send.confirm') }}
      </Button>
      <Button v-else-if="phase === 'failed'" data-transfer-again @click="retry">{{ t('transfer.send.again') }}</Button>
      <Button v-if="phase === 'done'" data-transfer-close @click="open = false">{{ t('transfer.send.close') }}</Button>
      <Button v-else variant="outline" data-transfer-cancel @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
