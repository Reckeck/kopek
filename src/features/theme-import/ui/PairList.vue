<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { FailingPair } from '@/shared/lib/theme/contrast'

import { formatRatio } from '../model/format-ratio'

/** Failing contrast pairs with their measured ratio and the minimum they need. */
defineProps<{ pairs: FailingPair[] }>()

const { t } = useI18n()
</script>

<template>
  <ul class="grid gap-1 text-sm" data-theme-import-pairs>
    <li v-for="pair in pairs" :key="`${pair.foreground}/${pair.background}`">
      {{
        t('themeImport.pair', {
          foreground: pair.foreground,
          background: pair.background,
          ratio: formatRatio(pair.ratio),
          min: pair.min,
        })
      }}
    </li>
  </ul>
</template>
