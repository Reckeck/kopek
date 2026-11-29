<script setup lang="ts">
import { Skeleton } from '@/shared/ui/skeleton'

/** The card's shape while a cold address reads the operation: nothing moves when it lands (rule 17). */
</script>

<template>
  <div class="grid content-start gap-4" aria-busy="true" data-tx-card-skeleton>
    <div class="grid gap-0.5">
      <div class="flex h-13 items-center"><Skeleton class="h-10 w-40" /></div>
      <div class="flex h-5 items-center"><Skeleton class="h-3.5 w-52" /></div>
    </div>
    <div class="grid">
      <div v-for="row in 4" :key="row" class="flex h-10.25 items-center justify-between border-b border-border last:border-b-0">
        <Skeleton class="h-3.5 w-16" />
        <Skeleton class="h-3.5 w-28" />
      </div>
    </div>
    <div class="flex h-7 items-center"><Skeleton class="h-3.5 w-40" /></div>
    <div class="flex gap-2"><Skeleton v-for="button in 3" :key="button" class="h-11 flex-1 rounded-xl" /></div>
  </div>
</template>
