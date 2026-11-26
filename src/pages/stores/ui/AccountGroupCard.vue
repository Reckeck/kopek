<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import type { AccountGroup } from '../lib/group-accounts'
import AccountRow from './AccountRow.vue'

/** A group of accounts (mockup «10 Accounts», Card): the group's name and sum, then its accounts as rows. */
const props = defineProps<{ group: AccountGroup; currency?: string }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" :data-account-group="props.group.key">
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
      <h3 class="truncate text-base font-medium">{{ t(`accountsScreen.group.${props.group.key}`) }}</h3>
      <span class="inline-flex shrink-0 items-center gap-0.5 text-sm font-medium text-muted-foreground tabular-nums">
        <Money :amount="props.group.total" :currency="props.currency" :decimals="0" />
        <ChevronRight class="size-4" />
      </span>
    </div>
    <div class="divide-y divide-border">
      <AccountRow v-for="node in props.group.nodes" :key="node.store.id" :node="node" :currency="props.currency" />
    </div>
  </Card>
</template>
