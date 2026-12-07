<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ListFilter, Network, Search } from 'lucide-vue-next'

import { CHAIN_LABELS } from '@/shared/lib/chains'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

/**
 * The filter of the operations: the address is the search, the network and the kind narrow it, hidden
 * ones come back with a switch. It applies at once; the value lives in the address of the page.
 */
const props = defineProps<{ modelValue: CryptoOpFilter; facets: CryptoOpFacets }>()
const emit = defineEmits<{ 'update:modelValue': [CryptoOpFilter] }>()
const { t } = useI18n()

const KINDS: CryptoTxKind[] = ['transfer', 'swap', 'approve', 'stake', 'unstake', 'claim', 'bridge', 'contract', 'unknown']
const patch = (change: Partial<CryptoOpFilter>) => emit('update:modelValue', { ...props.modelValue, ...change })
const address = computed({
  get: () => props.modelValue.address ?? '',
  set: (value: string) => patch({ address: value.trim() || undefined }),
})
/** The empty value is the «all» row of a picker: it clears the filter. */
const chain = computed({
  get: () => props.modelValue.chain ?? '',
  set: (value: string) => patch({ chain: value ? (value as Chain) : undefined }),
})
const kind = computed({
  get: () => props.modelValue.kind ?? '',
  set: (value: string) => patch({ kind: value ? (value as CryptoTxKind) : undefined }),
})
const chainOptions = computed(() => [
  { value: '', label: t('cryptoTrack.operations.filter.allNetworks') },
  ...props.facets.chains.map((item) => ({ value: item, label: CHAIN_LABELS[item] })),
])
const kindOptions = computed(() => [
  { value: '', label: t('cryptoTrack.operations.filter.allKinds') },
  ...KINDS.map((item) => ({ value: item, label: t(`cryptoTrack.operations.kind.${item}`) })),
])
</script>

<template>
  <div class="flex flex-wrap items-center gap-2" data-crypto-op-filter>
    <div class="relative min-w-0 flex-1 basis-56">
      <Search class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        v-model="address"
        class="pl-9"
        :aria-label="t('cryptoTrack.operations.filter.address')"
        :placeholder="t('cryptoTrack.operations.filter.address')"
        data-crypto-filter-address
      />
    </div>
    <OptionPicker
      v-model="chain"
      variant="chip"
      size="sm"
      :icon="Network"
      :options="chainOptions"
      :title="t('cryptoTrack.operations.filter.network')"
      :placeholder="t('cryptoTrack.operations.filter.network')"
      :aria-pressed="Boolean(chain)"
      data-crypto-filter-chain
    />
    <OptionPicker
      v-model="kind"
      variant="chip"
      size="sm"
      :icon="ListFilter"
      :options="kindOptions"
      :title="t('cryptoTrack.operations.filter.kind')"
      :placeholder="t('cryptoTrack.operations.filter.kind')"
      :aria-pressed="Boolean(kind)"
      data-crypto-filter-kind
    />
    <SwitchRow
      id="crypto-filter-hidden"
      plain
      class="w-auto"
      :label="t('cryptoTrack.operations.filter.hidden')"
      :model-value="props.modelValue.show_hidden"
      @update:model-value="(value: boolean) => patch({ show_hidden: value })"
    />
  </div>
</template>
