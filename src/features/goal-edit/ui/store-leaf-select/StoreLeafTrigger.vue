<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

/** The closed field of `StoreLeafSelect`: `Main bank › Savings · 1,234 $` or the hint. */
const props = defineProps<{ picked: StoreTreeNode | null; currency: string; placeholder?: string; invalid?: boolean; id?: string; open: boolean }>()

const { t } = useI18n()
</script>

<template>
  <Button
    :id="props.id"
    variant="field"
    :class="cn(!props.picked && 'text-muted-foreground', props.invalid && 'border-destructive')"
    :aria-invalid="props.invalid || undefined"
    aria-haspopup="listbox"
    :aria-expanded="props.open"
  >
    <span class="min-w-0 truncate">
      <template v-if="props.picked">
        {{ props.picked.path.join(' › ') }} ·
        <Money :amount="props.picked.subtree_base" :currency="props.currency" :decimals="0" />
      </template>
      <template v-else>{{ props.placeholder ?? t('store.pickLeaf') }}</template>
    </span>
    <ChevronDown class="size-4 shrink-0 opacity-50" />
  </Button>
</template>
