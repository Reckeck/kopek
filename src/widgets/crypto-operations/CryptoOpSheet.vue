<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { CryptoPurchaseHost } from '@/features/crypto-purchase-edit'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { cryptoOpInline, useCryptoOpOpen } from '@/shared/lib/crypto-op-card'
import { Dialog } from '@/shared/ui/dialog'

import CryptoOpCard from './ui/CryptoOpCard.vue'

/**
 * The card of an operation of the module over any screen (`?op=`), mounted once in the shell: a dialog over the list, a
 * bottom sheet on a phone. A page that draws the card in its panel claims it (`CryptoOpPanelHost`). The purchase form the
 * card and the rows open lives here too. Closed (×, Esc, «Back») it leaves the list where it was.
 */
const { t } = useI18n()
const { openId, close } = useCryptoOpOpen()
const open = computed({ get: () => !cryptoOpInline.value && Boolean(openId.value), set: (now: boolean) => !now && close() })
/** The closing sheet keeps its operation on screen while it slides away. */
const shownId = useHeldWhileClosed(open, openId)
</script>

<template>
  <Dialog v-model:open="open" overlay="crypto-op-card" size="sheet" plain :title="t('opCard.title')">
    <CryptoOpCard v-if="shownId" :op-id="shownId" />
  </Dialog>
  <CryptoPurchaseHost />
</template>
