<script setup lang="ts">
import { computed } from 'vue'
import { useMediaQuery } from '@vueuse/core'

import { useEntityNav } from '@/shared/lib/entity-link'
import { useTxCardHost } from '@/shared/lib/tx-details'

import TxCardPanel from './TxCardPanel.vue'

/**
 * The page's detail panel with the operation card on top of it (budget rework, W1): put into `PageColumn`'s `#panel`
 * around the page's own panel (or alone). On a wide window an open operation (`?open=tx:`) is drawn here instead of
 * the shell's sheet, in place of the page's own selection — one panel at a time, the card first; closing the card
 * (× or Back) shows the selection again. Narrower, or with `enabled` off, the slot is all there is and the shell
 * draws the sheet.
 */
const props = withDefaults(defineProps<{ enabled?: boolean }>(), { enabled: true })
defineSlots<{ default?(): unknown }>()

const nav = useEntityNav()
const wide = useMediaQuery('(min-width: 1024px)')
const active = computed(() => wide.value && props.enabled)
useTxCardHost(active)
const cardId = computed(() => (active.value && nav.top.value?.kind === 'tx' ? nav.top.value.id : null))
</script>

<template>
  <TxCardPanel v-if="cardId" :tx-id="cardId" @close="nav.back()" />
  <slot v-else />
</template>
