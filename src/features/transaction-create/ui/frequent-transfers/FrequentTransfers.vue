<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useStoreTree } from '@/shared/api/queries'
import { Button } from '@/shared/ui/button'
import { StoreDot } from '@/shared/ui/store-dot'

import { quickWalletNodes } from '../../lib/quick-wallets'
import { useFrequentTransfers } from '../../model/use-frequent-transfers'

/**
 * «Частые переводы» under the two sides of a transfer (boards 532158, 534325): the wallet pairs money
 * moved between most lately as chips «Тинькофф → Наличные»; a tap fills both sides, the pair on the
 * form is dark. Nothing shows until there is a history. Each wallet wears its colour as a dot (Q96).
 */
const from = defineModel<string>('from', { required: true })
const to = defineModel<string>('to', { required: true })
const { t } = useI18n()
const tree = useStoreTree()
const nodes = computed(() => quickWalletNodes(tree.data.value))
const pairs = useFrequentTransfers(
  () => nodes.value.map((node) => node.store.id),
  () => nodes.value.length > 1,
)
const name = (id: string) => nodes.value.find((node) => node.store.id === id)?.store.name ?? ''

function pick(pair: { from: string; to: string }) {
  from.value = pair.from
  to.value = pair.to
}
</script>

<template>
  <section v-if="pairs.length" class="grid gap-2" data-frequent-transfers>
    <h3 class="text-xs text-muted-foreground">{{ t('quickAdd.frequentTransfers') }}</h3>
    <div class="flex flex-wrap gap-2">
      <Button
        v-for="pair in pairs"
        :key="`${pair.from}>${pair.to}`"
        type="button"
        :variant="pair.from === from && pair.to === to ? 'default' : 'outline'"
        :class="['h-9 rounded-full px-3 text-sm font-medium', !(pair.from === from && pair.to === to) && 'bg-card text-foreground']"
        :aria-pressed="pair.from === from && pair.to === to"
        @click="pick(pair)"
      >
        <span><StoreDot :store-id="pair.from" />{{ name(pair.from) }} → <StoreDot :store-id="pair.to" />{{ name(pair.to) }}</span>
      </Button>
    </div>
  </section>
</template>
