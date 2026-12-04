<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Landmark, Percent, Plus, Repeat, TrendingUp } from 'lucide-vue-next'

import { useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Interactive } from '@/shared/ui/interactive'

/**
 * «Где используется» (boards 1032831, 478711): a row for each place the value goes. A rule's row
 * opens its scheme; the others open the places the form sets (`edit`). The board has no add row:
 * «Указать, куда подставлять» shows only while no row opens the form (nothing set, or rules only).
 */
const props = defineProps<{ uses: SourceUse[] }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()
const tree = useStoreTree()
const storeName = (id: string) => flattenStoreTree(tree.data.value ?? []).find((node) => node.store.id === id)?.store.name ?? ''

const rows = computed(() =>
  props.uses.map((use) => {
    if (use.kind === 'workflow')
      return { key: `w-${use.workflow_id}`, icon: Repeat, title: t('sources.editor.rule', { name: use.name }), hint: t('sources.editor.ruleHint'), link: use.workflow_id }
    if (use.kind === 'inflation')
      return { key: 'inflation', icon: Percent, title: t('sources.useInflation', { currency: use.currency.toUpperCase() }), hint: t('sources.editor.inflationHint') }
    if (use.kind === 'asset_price') return { key: 'price', icon: TrendingUp, title: use.asset_key, hint: t('sources.editor.priceHint') }
    return { key: 'deposit', icon: Landmark, title: storeName(use.store_id) || t('sources.uses.deposit'), hint: t('sources.editor.depositHint') }
  }),
)
const ROW = 'flex w-full items-center gap-3 px-4 py-3 text-left'
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="source-uses">
    <h2 class="px-4 pt-4 pb-1 text-base font-medium">{{ t('sources.editor.uses') }}</h2>
    <ul>
      <li v-for="row in rows" :key="row.key" class="border-b border-border last:border-b-0">
        <Interactive v-if="row.link" as-child kind="row">
        <RouterLink :to="{ name: 'workflow-edit', params: { id: row.link } }" :class="ROW">
          <IconBadge :icon="row.icon" size="md" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium">{{ row.title }}</span>
            <span class="text-sm text-muted-foreground">{{ row.hint }}</span>
          </span>
          <ChevronRight class="size-5 shrink-0 text-muted-foreground" />
        </RouterLink>
        </Interactive>
        <Button v-else variant="ghost" :class="[ROW, 'h-auto justify-start rounded-none font-normal whitespace-normal']" @click="emit('edit')">
          <IconBadge :icon="row.icon" size="md" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium">{{ row.title }}</span>
            <span class="text-sm text-muted-foreground">{{ row.hint }}</span>
          </span>
          <ChevronRight class="size-5 shrink-0 text-muted-foreground" />
        </Button>
      </li>
      <li v-if="rows.every((row) => row.link)">
        <Button variant="ghost" :class="[ROW, 'h-auto justify-start rounded-none font-normal text-muted-foreground']" data-source-uses-edit @click="emit('edit')">
          <Plus class="size-4" />
          {{ t('sources.editor.usesAdd') }}
        </Button>
      </li>
    </ul>
  </Card>
</template>
