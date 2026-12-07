<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Layers, Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Collapsible, CollapsibleContent } from '@/shared/ui/collapsible'
import { ListRow } from '@/shared/ui/list-row'

import type { ExpectedLine } from '@/entities/expected'
import { interactiveVariants } from '@/shared/ui/interactive'
import {
  type CapitalChange,
  type CapitalClass,
  type CapitalClassKey,
  type CapitalOpenKey,
  classLines,
  splitRented,
} from '../../lib/capital-classes'
import AccountRow from '../AccountRow.vue'
import ArchiveGroup from './ArchiveGroup.vue'
import CardHead from './CardHead.vue'
import ClassHead from './ClassHead.vue'
import TransitRow from './TransitRow.vue'

/**
 * «Из чего состоит» of «Капитал» (owner, 27.11; Q37): one list by class with its sum, share and change; a class opens
 * in place to its accounts as a tree. The crypto class lists its wallets, then — with the crypto module on (Q17) —
 * «Монеты и DeFi», a link to the crypto screen. It replaces the old «Счета» card, the right column and `/stores`.
 * «Добавить счёт» is the card's own action, and each class that «Новый счёт» can add to has a «+» of its own (`addable`).
 * Rented homes sit under «Снимаю» after the owned property; «Архив · N» closes the list (owner 07.12).
 */
const props = defineProps<{
  classes: CapitalClass[]
  changes: Map<CapitalClassKey, CapitalChange>
  /** The crypto module's link under the crypto class: its coin and open position counts; `null` with the module off. */
  crypto: { coins: number; positions: number } | null
  currency?: string
  /** Own money on the way (v34-q2): a line of its own after the classes; none, no line. */
  transit?: { total: number; lines: readonly ExpectedLine[] }
  /** The archived top-level accounts and property; both empty — no «Архив» row. */
  archive?: { accounts: StoreTreeNode[]; property: StoreTreeNode[] }
  /** The classes «Новый счёт» has a kind for: they get a «+». */
  addable?: readonly CapitalClassKey[]
}>()
const emit = defineEmits<{ add: [key: CapitalClassKey | null] }>()
const opened = defineModel<CapitalOpenKey[]>('opened', { default: () => [] })
const { t } = useI18n()

const toggle = (key: CapitalOpenKey, open: boolean) => {
  opened.value = open ? [...opened.value, key] : opened.value.filter((entry) => entry !== key)
}
/** A class with its lines: owned first; a rented home is not an asset, so it follows under «Снимаю». */
const rows = computed(() =>
  props.classes.map((entry) => {
    const { owned, rented } = entry.key === 'property' ? splitRented(entry.nodes) : { owned: entry.nodes, rented: [] }
    return { entry, owned: classLines(owned), rented: classLines(rented) }
  }),
)
const archived = () => (props.archive?.accounts.length ?? 0) + (props.archive?.property.length ?? 0)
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
    <CardHead :title="t('capitalScreen.classes.title')">
      <template #action>
        <Button variant="outline" size="sm" data-tour="capital-add" data-new-account @click="emit('add', null)">
          <Plus class="size-4" />{{ t('capitalScreen.addAccount') }}
        </Button>
      </template>
    </CardHead>
    <div class="divide-y divide-border border-t border-border">
      <Collapsible
        v-for="{ entry, owned, rented } in rows"
        :key="entry.key"
        :open="opened.includes(entry.key)"
        :data-capital-class="entry.key"
        @update:open="(open: boolean) => toggle(entry.key, open)"
      >
        <div class="flex items-center">
          <ClassHead :entry="entry" :change="props.changes.get(entry.key)" :open="opened.includes(entry.key)" :currency="props.currency" />
          <!-- The place is kept for every class, so the sums line up whether a class can be added to or not (rule 17). -->
          <span class="mr-2 flex size-10 shrink-0 items-center justify-center">
            <Button
              v-if="props.addable?.includes(entry.key)"
              type="button"
              variant="ghost"
              size="icon"
              :aria-label="t('capitalScreen.classes.addTo', { name: t(`capitalScreen.class.${entry.key}`) })"
              :data-capital-class-add="entry.key"
              @click="emit('add', entry.key)"
            >
              <Plus class="size-4" />
            </Button>
          </span>
        </div>
        <CollapsibleContent>
          <div class="divide-y divide-border border-t border-border bg-muted/30" data-capital-class-accounts>
            <AccountRow
              v-for="line in owned"
              :key="line.node.store.id"
              :node="line.node"
              :depth="line.depth"
              :currency="props.currency"
            />
            <template v-if="rented.length">
              <h4 class="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground" data-capital-renting>{{ t('capitalScreen.classes.renting') }}</h4>
              <AccountRow
                v-for="line in rented"
                :key="line.node.store.id"
                :node="line.node"
                :depth="line.depth"
                :currency="props.currency"
              />
            </template>
            <RouterLink
              v-if="entry.key === 'crypto' && props.crypto"
              :to="{ name: 'capital-crypto' }"
              class="flex items-center gap-3 px-4" :class="interactiveVariants({ kind: 'row' })"
              data-capital-crypto-row
            >
              <ListRow class="min-w-0 flex-1" :title="t('capitalScreen.classes.coins')" :subtitle="cryptoSubtitle()" :icon="Layers" />
              <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
            </RouterLink>
          </div>
        </CollapsibleContent>
      </Collapsible>
      <TransitRow v-if="props.transit?.total" :total="props.transit.total" :lines="props.transit.lines" :currency="props.currency" />
      <ArchiveGroup
        v-if="props.archive && archived() > 0"
        :open="opened.includes('archive')"
        :accounts="props.archive.accounts"
        :property="props.archive.property"
        :currency="props.currency"
        @update:open="(open: boolean) => toggle('archive', open)"
      />
    </div>
  </Card>
</template>
