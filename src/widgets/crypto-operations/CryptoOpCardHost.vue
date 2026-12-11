<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMediaQuery } from '@vueuse/core'

import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { DetailPanel } from '@/shared/ui/detail-panel'
import { Dialog } from '@/shared/ui/dialog'

import { useCryptoOpOpen } from './model/use-crypto-op-open'
import CryptoOpCard from './ui/CryptoOpCard.vue'

/**
 * The card of the operation in the address (`?op=`), put into `PageColumn`'s `#panel`: the sticky panel beside the list on
 * a wide window, a dialog over it on a narrower one, a bottom sheet on a phone. Closed (×, Esc, «Back») it leaves the list
 * where it was.
 */
const { t } = useI18n()
const { openId, close } = useCryptoOpOpen()
const wide = useMediaQuery('(min-width: 1024px)')
const inPanel = computed(() => wide.value && Boolean(openId.value))
const sheetOpen = computed({ get: () => !wide.value && Boolean(openId.value), set: (now: boolean) => !now && close() })
/** The closing sheet keeps its operation on screen while it slides away. */
const shownId = useHeldWhileClosed(sheetOpen, openId)
</script>

<template>
  <DetailPanel v-if="inPanel" :content-key="openId" :aria-label="t('opCard.title')" data-crypto-op-panel @close="close">
    <div class="flex flex-col gap-4 px-6 pt-4 pb-6">
      <h2 class="heading-section min-w-0 truncate pr-8">{{ t('opCard.title') }}</h2>
      <CryptoOpCard :op-id="openId" />
    </div>
  </DetailPanel>
  <Dialog v-model:open="sheetOpen" overlay="crypto-op-card" size="sheet" plain :title="t('opCard.title')">
    <CryptoOpCard v-if="shownId" :op-id="shownId" />
  </Dialog>
</template>
