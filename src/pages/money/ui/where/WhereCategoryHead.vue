<script setup lang="ts">
import { Money } from '@/entities/currency'
import { categoryIcon } from '@/shared/lib/category-icons'
import { Badge } from '@/shared/ui/badge'
import { IconBadge } from '@/shared/ui/icon-badge'
import { ProgressBar } from '@/shared/ui/progress-bar'

/** A category's line of «Куда ушли деньги» (boards 524274, 524802): icon, name, «+1 800 ₽» over the limit, sum, bar. */
const props = defineProps<{ category: string; name: string; amount: number; over: number; bar: number; currency?: string }>()
</script>

<template>
  <IconBadge :icon="categoryIcon(props.category)" size="sm" class="shrink-0" />
  <span class="grid min-w-0 flex-1 gap-1 pt-0.5">
    <span class="flex items-center gap-2 text-sm">
      <span class="min-w-0 flex-1 truncate font-medium">{{ props.name }}</span>
      <Badge v-if="props.over > 0" variant="destructive" class="shrink-0 tabular-nums">
        +<Money :amount="props.over" :currency="props.currency" :decimals="0" />
      </Badge>
      <Money class="shrink-0 font-medium" :amount="props.amount" :currency="props.currency" :decimals="0" />
    </span>
    <ProgressBar :value="props.bar" :tone="props.over > 0 ? 'destructive' : 'primary'" :label="props.name" />
  </span>
</template>
