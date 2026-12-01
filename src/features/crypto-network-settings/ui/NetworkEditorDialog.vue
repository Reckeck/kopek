<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormValidation } from '@/shared/lib/form'
import { parseError } from '@/shared/api/ipc'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { type EndpointField, validateEndpoint } from '../lib/endpoint'
import { useSaveNetwork, useTestNetwork } from '../model/use-crypto-network'

/**
 * The nodes of one network: your own RPC node and Blockscout (an empty field is the preset), a test of each and
 * «Вернуть по умолчанию». The explorer and the Blockscout key stay as they are. Below protection level 3 the
 * addresses are read-only. The save button stays active; a wrong address is said under its field (rule 13).
 */
const props = defineProps<{ network: NetworkView | null; editable: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useSaveNetwork()
const test = useTestNetwork()

const own = (endpoint: EndpointView) => (endpoint.custom ? endpoint.value : '')
const rpc = ref('')
const blockscout = ref('')
const refusal = ref('')

watch(
  [open, () => props.network?.chain],
  () => {
    if (!open.value || !props.network) return
    rpc.value = own(props.network.rpc)
    blockscout.value = own(props.network.blockscout)
    refusal.value = ''
  },
  { immediate: true },
)

const scoutHint = computed(() =>
  props.network?.blockscout.presets.length
    ? t('cryptoTrack.network.blockscoutHint', { preset: props.network.blockscout.presets[0] })
    : t('cryptoTrack.network.blockscoutNone'),
)

const form = useFormValidation(
  () => ({ rpc: validateEndpoint('rpc', rpc.value), blockscout: validateEndpoint('blockscout', blockscout.value) }),
  { resetOn: open },
)

const input = (rpcUrl: string, scoutUrl: string): SetNetworkSettingsInput => ({
  chain: props.network?.chain ?? 'ethereum',
  rpc: rpcUrl.trim(),
  blockscout: scoutUrl.trim(),
  explorer: props.network ? own(props.network.explorer) : '',
})

function persist(rpcUrl: string, scoutUrl: string) {
  refusal.value = ''
  save.mutate(input(rpcUrl, scoutUrl), {
    onSuccess: () => (open.value = false),
    onError: (error) => (refusal.value = parseError(error).message),
  })
}

function check(field: Extract<EndpointField, 'rpc' | 'blockscout'>) {
  const url = field === 'rpc' ? rpc.value : blockscout.value
  if (!props.network || validateEndpoint(field, url)) return void form.submit(() => undefined)
  test.mutate({ label: props.network.label, input: { chain: props.network.chain, kind: field, url: url.trim() || undefined } })
}

function reset() {
  rpc.value = ''
  blockscout.value = ''
  persist('', '')
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    form-id="crypto-network-form"
    overlay="crypto-network"
    :title="t('cryptoTrack.network.editTitle', { name: props.network?.label ?? '' })"
    :description="t('cryptoTrack.network.editHint')"
    :pending="save.isPending.value"
    @submit="form.submit(() => persist(rpc, blockscout), $event)"
  >
    <Alert v-if="!props.editable" data-network-level-required>
      <AlertDescription>{{ t('cryptoTrack.network.levelRequired') }}</AlertDescription>
    </Alert>
    <template v-if="props.network">
      <FormField
        for="crypto-network-rpc"
        :label="t('cryptoTrack.network.rpc')"
        :error="form.error('rpc')"
        :hint="t('cryptoTrack.network.rpcHint', { preset: props.network.rpc.presets[0] ?? '' })"
      >
        <Input
          id="crypto-network-rpc"
          v-model="rpc"
          :disabled="!props.editable"
          inputmode="url"
          autocomplete="off"
          spellcheck="false"
          :placeholder="props.network.rpc.presets[0]"
        />
      </FormField>
      <FormField
        for="crypto-network-blockscout"
        :label="t('cryptoTrack.network.blockscout')"
        :error="form.error('blockscout')"
        :hint="scoutHint"
      >
        <Input
          id="crypto-network-blockscout"
          v-model="blockscout"
          :disabled="!props.editable"
          inputmode="url"
          autocomplete="off"
          spellcheck="false"
          :placeholder="props.network.blockscout.presets[0]"
        />
      </FormField>
      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" type="button" :loading="test.isPending.value" data-network-test-rpc @click="check('rpc')">
          {{ t('cryptoTrack.network.testRpc') }}
        </Button>
        <Button variant="outline" size="sm" type="button" :loading="test.isPending.value" data-network-test-scout @click="check('blockscout')">
          {{ t('cryptoTrack.network.testScout') }}
        </Button>
        <Button variant="ghost" size="sm" type="button" :disabled="save.isPending.value || !props.editable" data-network-reset @click="reset">
          {{ t('cryptoTrack.network.reset') }}
        </Button>
      </div>
      <p v-if="refusal" class="text-sm text-destructive" role="alert">{{ refusal }}</p>
    </template>

  </FormDialog>
</template>
