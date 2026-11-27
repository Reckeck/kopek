<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Dialog } from '@/shared/ui/dialog'
import { converterFrom, converterOpen } from '@/shared/lib/converter'

import ConverterPanel from './ui/ConverterPanel.vue'

/** The converter on its own, from the command palette or a wallet's header. */
const { t } = useI18n()
/** Each opening mounts a fresh panel; the closing dialog keeps the one it showed while it slides away. */
const opening = ref(0)
watch(converterOpen, (isOpen) => {
  if (isOpen) opening.value += 1
}, { immediate: true })
</script>

<template>
  <Dialog overlay="converter" v-model:open="converterOpen" :title="t('rates.converter')" size="sm">
    <ConverterPanel v-if="opening" :key="opening" :from="converterFrom" />
  </Dialog>
</template>
