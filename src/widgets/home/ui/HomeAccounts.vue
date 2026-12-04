<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { rentedFigureLabel, StoreRowLink } from '@/entities/store'
import { useIsPhone } from '@/shared/lib/phone'
import { storeIcon } from '@/shared/lib/store-icons'
import { storeColor, tintStyle } from '@/shared/lib/store-tint'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { SectionState } from '@/shared/ui/section-state'
import { Interactive } from '@/shared/ui/interactive'

import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'
import { Scroller } from '@/shared/ui/scroller'

/** «Счета» (board 459404): the live top-level accounts, capital in the header link. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()
const isPhone = useIsPhone()

const query = computed(() => props.home.tree)
const currency = computed(() => props.home.summary.data.value?.currency)
const capital = computed(() => props.home.capital.value)

/** Board 459404 «Bybit · 2 354 USDT ≈ 220 700 ₽»: an account of one asset other than the base currency shows it, the base under it. */
function singleAsset(node: StoreTreeNode) {
  const [only, ...rest] = node.balances
  if (!only || rest.length) return null
  const code = only.asset.symbol.toLowerCase()
  if (code === (currency.value ?? '').toLowerCase()) return null
  // «2 354 USDT», «260 500 ₽» whole; a small holding like «0,04 BTC» keeps its digits.
  return { amount: only.quantity, code, decimals: Math.abs(Number(only.quantity)) >= 100 ? 0 : undefined }
}
const rows = computed(() => props.home.accounts.value.map((node) => ({ node, single: singleAsset(node), rent: rentedFigureLabel(node.store, t) })))
</script>

<template>
  <!-- Phone (board 460443): the header on the page, tiles 150 wide, padding 14, gap 10, 8 apart. -->
  <section v-if="isPhone" class="grid gap-4" data-home-card="accounts">
    <div class="flex items-center justify-between gap-3">
      <h3 class="text-base font-medium">{{ t('homeScreen.accounts.title') }}</h3>
      <RouterLink :to="{ name: 'money-wealth' }" class="-my-2.5 flex min-w-0 items-center gap-0.5 py-2.5 text-sm font-medium text-muted-foreground">
        <span class="inline-flex min-w-0 items-baseline gap-1 truncate">
          {{ t('home.figures.capital') }}
          <Money v-if="capital" :amount="capital.value" :currency="currency" :decimals="0" />
        </span>
        <ChevronRight class="size-4 shrink-0" />
      </RouterLink>
    </div>
    <SectionState
      compact
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!props.home.accounts.value.length"
      :empty-title="t('homeScreen.accounts.empty')"
      :rows="1"
      @retry="query.refetch()"
    >
      <Scroller orientation="horizontal" class="flex snap-x gap-2" data-home-accounts-scroll>
        <EntityMenu v-for="{ node, rent } in rows" :key="node.store.id" :target="{ kind: 'store', id: node.store.id }" :title="node.store.name">
        <Interactive as-child kind="row">
        <RouterLink
          :to="{ name: 'wallet', params: { id: node.store.id } }"
          class="grid w-[150px] shrink-0 snap-start gap-2.5 rounded-lg border border-border bg-card p-3.5"
        >
          <span class="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <component
              :is="storeIcon(node.store)"
              class="size-4.5 shrink-0"
              :class="storeColor(node.store) && 'store-tint'"
              :style="tintStyle(storeColor(node.store))"
              :data-store-color="storeColor(node.store) || undefined"
            />
            <span class="truncate">{{ node.store.name }}</span>
          </span>
          <span class="truncate text-base font-medium tabular-nums">
            <span v-if="rent" class="font-normal text-muted-foreground">{{ rent }}</span>
            <Money v-else :amount="node.subtree_base" :currency="currency" :decimals="0" />
          </span>
        </RouterLink>
        </Interactive>
        </EntityMenu>
      </Scroller>
    </SectionState>
  </section>
  <Card v-else flush class="overflow-hidden" data-home-card="accounts">
    <HomeCardHeader :title="t('homeScreen.accounts.title')" :to="{ name: 'money-wealth' }">
      <template #link>
        <span class="inline-flex items-baseline gap-1">
          {{ t('home.figures.capital') }}
          <Money v-if="capital" :amount="capital.value" :currency="currency" :decimals="0" />
        </span>
      </template>
    </HomeCardHeader>
    <SectionState
      compact
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!props.home.accounts.value.length"
      :empty-title="t('homeScreen.accounts.empty')"
      :rows="3"
      @retry="query.refetch()"
    >
      <div class="divide-y divide-border">
        <StoreRowLink v-for="{ node, single, rent } in rows" :key="node.store.id" :node="node" size="large">
          <template #value>
            <span v-if="single" class="grid justify-items-end">
              <Money :amount="single.amount" :currency="single.code" :decimals="single.decimals" />
              <span class="text-xs font-normal text-muted-foreground">≈ <Money :amount="node.subtree_base" :currency="currency" :decimals="0" /></span>
            </span>
            <span v-else-if="rent" class="font-normal text-muted-foreground">{{ rent }}</span>
            <Money v-else :amount="node.subtree_base" :currency="currency" :decimals="0" />
          </template>
        </StoreRowLink>
      </div>
    </SectionState>
  </Card>
</template>
