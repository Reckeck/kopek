<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency/ui/money'
import type { ThemeMode, ThemeTokens } from '@/shared/lib/theme/types'
import { Button } from '@/shared/ui/button'

/**
 * Live preview (CE3): a sample card with amounts, a chart strip and buttons. The validated token map is set as
 * inline custom properties on this one element, so the active theme and the document root stay untouched; the
 * preview vanishes with the editor. Only the token map is applied, never raw CSS text.
 */
const props = defineProps<{ tokens: ThemeTokens; mode: ThemeMode }>()

const { t } = useI18n()
const scoped = computed(() => ({ ...props.tokens, colorScheme: props.mode }))
const BARS = [3, 5, 4, 7, 6, 8, 5, 9]
const SERIES = 5
</script>

<template>
  <section
    class="grid gap-3 rounded-lg border border-border bg-background p-3 text-foreground"
    :class="{ dark: mode === 'dark' }"
    :style="scoped"
    :aria-label="t('themeEditor.preview')"
    data-theme-preview
  >
    <div class="grid gap-2 rounded-lg border border-border bg-card p-3 text-card-foreground">
      <span class="text-sm text-muted-foreground">{{ t('themeEditor.previewBalance') }}</span>
      <Money amount="1234.56" currency="usd" :convert="false" />
      <div class="flex flex-wrap gap-3 text-sm">
        <Money amount="250" currency="usd" flow="income" :convert="false" />
        <Money amount="80.5" currency="usd" flow="expense" :convert="false" />
      </div>
    </div>

    <div class="flex h-12 items-end gap-1" aria-hidden="true" data-theme-preview-chart>
      <span
        v-for="(height, index) in BARS"
        :key="index"
        class="w-full rounded-sm"
        :class="`bg-chart-${(index % SERIES) + 1}`"
        :style="{ height: `${height * 10}%` }"
      />
    </div>

    <div class="flex flex-wrap gap-2">
      <Button type="button" tabindex="-1">{{ t('themeEditor.previewPrimary') }}</Button>
      <Button type="button" variant="secondary" tabindex="-1">{{ t('themeEditor.previewSecondary') }}</Button>
      <Button type="button" variant="destructive" tabindex="-1">{{ t('themeEditor.previewDestructive') }}</Button>
    </div>
  </section>
</template>
