<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Layers } from 'lucide-vue-next'

import { Card } from '@/shared/ui/card'
import { Collapsible, CollapsibleContent } from '@/shared/ui/collapsible'
import { ListRow } from '@/shared/ui/list-row'

import type { ExpectedLine } from '@/entities/expected'
import { type CapitalChange, type CapitalClass, type CapitalClassKey, classLines } from '../../lib/capital-classes'
import AccountRow from '../AccountRow.vue'
import CardHead from './CardHead.vue'
import ClassHead from './ClassHead.vue'
import TransitRow from './TransitRow.vue'

/**
 * «Из чего состоит» of «Капитал» (owner, 27.11; Q37): one list by class with its sum, share and change; a class opens
 * in place to its accounts as a tree. The crypto class lists its wallets, then — with the crypto module on (Q17) —
 * «Монеты и DeFi», a link to the crypto screen. It replaces the old «Счета» card, the right column and `/stores`.
 */
const props = defineProps<{
  classes: CapitalClass[]
  changes: Map<CapitalClassKey, CapitalChange>
  /** The crypto module's link under the crypto class: its coin and open position counts; `null` with the module off. */
  crypto: { coins: number; positions: number } | null
  currency?: string
  /** Own money on the way (v34-q2): a line of its own after the classes; none, no line. */
  transit?: { total: number; lines: readonly ExpectedLine[] }
}>()
const opened = defineModel<CapitalClassKey[]>('opened', { default: () => [] })
const { t } = useI18n()

const toggle = (key: CapitalClassKey, open: boolean) => {
  opened.value = open ? [...opened.value, key] : opened.value.filter((entry) => entry !== key)
}
const cryptoSubtitle = () =>
  [
    t('capitalScreen.classes.coinsCount', props.crypto?.coins ?? 0),
    props.crypto?.positions ? t('capitalScreen.cryptoRow.positions', props.crypto.positions) : null,
  ]
    .filter(Boolean)
    .join(' · ')
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="capital-classes" data-capital-classes>
    <CardHead :title="t('capitalScreen.classes.title')" />
    <div class="divide-y divide-border border-t border-border">
      <Collapsible
        v-for="entry in props.classes"
        :key="entry.key"
        :open="opened.includes(entry.key)"
        :data-capital-class="entry.key"
        @update:open="(open: boolean) => toggle(entry.key, open)"
      >
        <ClassHead :entry="entry" :change="props.changes.get(entry.key)" :open="opened.includes(entry.key)" :currency="props.currency" />
        <CollapsibleContent>
          <div class="divide-y divide-border border-t border-border bg-muted/30" data-capital-class-accounts>
            <AccountRow
              v-for="line in classLines(entry.nodes)"
              :key="line.node.store.id"
              :node="line.node"
              :depth="line.depth"
              :currency="props.currency"
            />
            <RouterLink
              v-if="entry.key === 'crypto' && props.crypto"
              :to="{ name: 'capital-crypto' }"
              class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
                pointer-fine:hover:bg-muted/50"
              data-capital-crypto-row
            >
              <ListRow class="min-w-0 flex-1" :title="t('capitalScreen.classes.coins')" :subtitle="cryptoSubtitle()" :icon="Layers" />
              <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
            </RouterLink>
          </div>
        </CollapsibleContent>
      </Collapsible>
      <TransitRow v-if="props.transit?.total" :total="props.transit.total" :lines="props.transit.lines" :currency="props.currency" />
    </div>
  </Card>
</template>
