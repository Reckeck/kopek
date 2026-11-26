<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { StoreRowLink } from '@/entities/store'
import { useIsPhone } from '@/shared/lib/phone'
import { storeIcon } from '@/shared/lib/store-icons'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'

/** «Счета» (board 459404): the live top-level accounts, capital in the header link. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()
const isPhone = useIsPhone()

const query = computed(() => props.home.tree)
const currency = computed(() => props.home.summary.data.value?.currency)
const capital = computed(() => props.home.capital.value)
</script>

<template>
  <Card flush class="overflow-hidden" data-home-card="accounts">
    <HomeCardHeader :title="t('homeScreen.accounts.title')" :to="{ name: 'stores' }">
      <template #link>
        {{ t('home.figures.capital') }}
        <Money v-if="capital" :amount="capital.value" :currency="currency" :decimals="0" />
      </template>
    </HomeCardHeader>
    <SectionState
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!props.home.accounts.value.length"
      :empty-title="t('homeScreen.accounts.empty')"
      :rows="3"
      @retry="query.refetch()"
    >
      <div v-if="isPhone" class="flex snap-x gap-2 overflow-x-auto px-4 pb-4" data-home-accounts-scroll>
        <RouterLink
          v-for="node in props.home.accounts.value"
          :key="node.store.id"
          :to="{ name: 'wallet', params: { id: node.store.id } }"
          class="grid w-36 shrink-0 snap-start gap-2 rounded-lg border border-border p-3"
        >
          <IconBadge :icon="storeIcon(node.store)" size="sm" />
          <span class="truncate text-sm">{{ node.store.name }}</span>
          <span class="text-sm font-semibold tabular-nums"><Money :amount="node.subtree_base" :currency="currency" :decimals="0" /></span>
        </RouterLink>
      </div>
      <div v-else class="divide-y divide-border border-t border-border px-3">
        <StoreRowLink v-for="node in props.home.accounts.value" :key="node.store.id" :node="node">
          <template #value><Money :amount="node.subtree_base" :currency="currency" :decimals="0" /></template>
        </StoreRowLink>
      </div>
    </SectionState>
  </Card>
</template>
