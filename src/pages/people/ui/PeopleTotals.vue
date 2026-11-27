<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { Skeleton } from '@/shared/ui/skeleton'

/**
 * «Вам должны» and «Вы должны» (boards 847604, 848546: two tiles 88 tall, padding 16, radius 16, label 14, figure 28):
 * the debts over everyone; a tile opens «Долги» (board 858694, «Люди › сводка»).
 */
const props = defineProps<{ owedToMe: number; iOwe: number; currency: string; loading?: boolean; linked?: boolean }>()
const { t } = useI18n()

const TILES = [
  { key: 'owedToMe', tint: 'bg-success-soft' },
  { key: 'iOwe', tint: 'bg-destructive-soft' },
] as const
</script>

<template>
  <component
    :is="props.linked ? RouterLink : 'div'"
    v-for="tile in TILES"
    :key="tile.key"
    :to="props.linked ? { name: 'people-debts' } : undefined"
    class="grid min-w-0 gap-0.5 rounded-lg p-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    :class="tile.tint"
    :data-people-total="tile.key"
  >
    <span class="truncate text-sm text-muted-foreground">{{ t(`peopleScreen.${tile.key}`) }}</span>
    <span class="figure truncate">
      <Skeleton v-if="props.loading" class="my-1 h-6.5 w-28" />
      <Money v-else :amount="props[tile.key]" :currency="props.currency" :decimals="0" />
    </span>
  </component>
</template>
