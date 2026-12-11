<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useStoreTree } from '@/shared/api/queries'
import { EntityLink } from '@/shared/ui/entity-link'
import { StoreDot } from '@/shared/ui/store-dot'

import { opPlace } from '../lib/op-view'
import { walletOfAccount } from '../lib/purchase-view'
import CryptoOpFact from './CryptoOpFact.vue'

/** The wallet the operation belongs to, leading to its page, with the network or the exchange under it. */
const props = defineProps<{ row: CryptoOpRow }>()
const { t } = useI18n()
const tree = useStoreTree()
const wallet = computed(() => walletOfAccount(tree.data.value ?? [], props.row.account_id))
const place = computed(() => opPlace(props.row))
</script>

<template>
  <CryptoOpFact :label="t('cryptoTrack.operations.detail.wallet')">
    <span class="inline-flex min-w-0 items-center" data-crypto-op-wallet>
      <template v-if="wallet">
        <StoreDot :store-id="wallet.store.id" /><EntityLink :target="{ kind: 'store', id: wallet.store.id }" :label="wallet.store.name" plain class="touch-hit" />
      </template>
      <template v-else>{{ props.row.account_name }}</template>
    </span>
    <template v-if="place" #hint>{{ place }}</template>
  </CryptoOpFact>
</template>
