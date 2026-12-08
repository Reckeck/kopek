<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { CATEGORY_COLORS } from '@/shared/lib/category-icon-set'
import { Button } from '@/shared/ui/button'

/** «Цвет фона»: the ten swatches of the board; the picked one wears a ring. */
const color = defineModel<string | undefined>({ required: true })
const { t } = useI18n()
</script>

<template>
  <div class="grid gap-2" data-category-icon-colors>
    <h4 class="text-xs font-medium text-muted-foreground">{{ t('categoryIcon.color') }}</h4>
    <div class="grid grid-cols-5 justify-items-center gap-1.5 sm:grid-cols-10" :aria-label="t('categoryIcon.color')">
      <Button
        v-for="name in CATEGORY_COLORS"
        :key="name"
        type="button"
        variant="ghost"
        size="icon"
        class="rounded-full border border-border p-0 hover:opacity-90"
        :class="(color ?? 'neutral') === name && 'ring-2 ring-foreground ring-offset-2 ring-offset-card'"
        :style="{ background: `var(--category-${name})` }"
        :aria-pressed="(color ?? 'neutral') === name"
        :aria-label="t(`categoryIcon.colors.${name}`)"
        :data-category-color="name"
        @click="color = name === 'neutral' ? undefined : name"
      />
    </div>
  </div>
</template>
