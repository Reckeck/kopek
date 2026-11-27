<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { ConverterPanel } from '@/features/currency-convert'
import { Card } from '@/shared/ui/card'

/**
 * «Инструменты › Конвертер» (owner, 27.11): A ↔ B at today's rate or on a date, the same panel as the palette's
 * converter; `?from=` starts it on a currency.
 */
const { t } = useI18n()
const route = useRoute()
const from = computed(() => (typeof route.query.from === 'string' ? route.query.from.toLowerCase() : null))
</script>

<template>
  <div class="grid max-w-mid gap-4" data-converter-page>
    <p class="text-sm text-muted-foreground">{{ t('tools.converterHint') }}</p>
    <Card data-tour="tools-converter">
      <ConverterPanel :from="from" />
    </Card>
  </div>
</template>
