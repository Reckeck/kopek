<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMediaQuery } from '@vueuse/core'

import { useCryptoOpCardHost, useCryptoOpOpen } from '@/shared/lib/crypto-op-card'
import { DetailPanel } from '@/shared/ui/detail-panel'

import CryptoOpCard from './ui/CryptoOpCard.vue'

/**
 * The page's detail panel with the card of an operation of the module on top of it (`?op=`): put into `PageColumn`'s
 * `#panel` inside `TxCardHost`, around the page's own panel (or alone). On a wide window the card takes the place of the
 * page's own selection and gives it back when closed; narrower, or with `enabled` off, the slot is all there is and the
 * shell draws the sheet (`CryptoOpSheet`).
 */
const props = withDefaults(defineProps<{ enabled?: boolean }>(), { enabled: true })
defineSlots<{ default?(): unknown }>()
const { t } = useI18n()
const { openId, close } = useCryptoOpOpen()
const wide = useMediaQuery('(min-width: 1024px)')
const active = computed(() => wide.value && props.enabled)
useCryptoOpCardHost(active)
</script>

<template>
  <DetailPanel v-if="active && openId" :content-key="openId" :aria-label="t('opCard.title')" data-crypto-op-panel @close="close">
    <div class="flex min-h-0 flex-1 flex-col gap-4 px-6 pt-4 pb-6">
      <h2 class="heading-section min-w-0 shrink-0 truncate pr-8">{{ t('opCard.title') }}</h2>
      <CryptoOpCard :op-id="openId" />
    </div>
  </DetailPanel>
  <slot v-else />
</template>
