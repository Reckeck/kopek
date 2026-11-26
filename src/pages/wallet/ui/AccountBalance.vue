<script setup lang="ts">
import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

/** The account's sum (board 386151, Box): «Тинькофф · Карта» over the figure. */
const props = defineProps<{ label: string; amount: string | number; currency?: string }>()
</script>

<template>
  <Card flush class="grid gap-0.5 rounded-xl p-5" data-account-balance>
    <p class="truncate text-sm text-muted-foreground">{{ props.label }}</p>
    <p class="figure"><Money :amount="props.amount" :currency="props.currency" :decimals="0" /></p>
  </Card>
</template>
