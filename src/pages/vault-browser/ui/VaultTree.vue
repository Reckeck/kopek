<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronRight, Lock } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import type { BadgeVariant } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

import { formatBytes } from '../model/json'
import type { VaultBrowser } from '../model/use-vault-browser'

/**
 * Groups, then the fields of `VaultDoc` under each: the name, how many records, the size and where it lives (synced,
 * this device, derived). `nested`: the records of the picked collection open right under its row (the desktop tree);
 * a phone shows them on their own screen. Up and Down move between rows, Enter opens one.
 */
const props = defineProps<{ browser: VaultBrowser; nested: boolean }>()
defineSlots<{ records(): unknown }>()
const { t } = useI18n()

const SCOPE_VARIANT: Record<string, BadgeVariant> = { synced: 'success', device: 'neutral', derived: 'warning' }
const closed = ref(new Set<string>())
function toggle(id: string) {
  const next = new Set(closed.value)
  if (!next.delete(id)) next.add(id)
  closed.value = next
}
/** The groups with their fold state: one row model, read once per row. */
const shown = computed(() => props.browser.groups.value.map((group) => ({ ...group, open: !closed.value.has(group.id) })))

function step(event: KeyboardEvent, by: number) {
  const tree = event.currentTarget as HTMLElement
  const rows = [...tree.querySelectorAll<HTMLElement>('[data-tree-row]')]
  const at = rows.indexOf(document.activeElement as HTMLElement)
  const next = rows[Math.max(0, Math.min(rows.length - 1, at + by))]
  if (!next) return
  event.preventDefault()
  next.focus()
}
</script>

<template>
  <EmptyState v-if="props.browser.groups.value.length === 0" compact :title="t('vaultBrowser.noCollections')" />
  <div v-else class="grid min-w-0 gap-1" role="tree" data-vault-tree @keydown.down="step($event, 1)" @keydown.up="step($event, -1)">
    <section v-for="group in shown" :id="`group-${group.id}`" :key="group.id" class="min-w-0" :data-vault-group="group.id">
      <Button
        variant="ghost"
        size="block"
        class="w-full gap-1.5 px-1.5 text-sm font-medium"
        :aria-expanded="group.open"
        data-tree-row
        data-vault-group-toggle
        @click="toggle(group.id)"
      >
        <component :is="group.open ? ChevronDown : ChevronRight" class="size-4 shrink-0 text-muted-foreground" />
        <span class="min-w-0 flex-1 truncate">{{ t(`vaultBrowser.group.${group.id}`) }}</span>
        <span class="text-xs font-normal tabular-nums text-muted-foreground">{{ group.collections.length }}</span>
      </Button>
      <ul v-if="group.open" class="grid min-w-0 pl-3">
        <li v-for="row in group.collections" :key="row.name" class="min-w-0">
          <Button
            variant="row"
            size="block"
            :class="cn('w-full min-w-0 gap-2', props.browser.collectionName.value === row.name && 'bg-selected')"
            :aria-current="props.browser.collectionName.value === row.name ? 'true' : undefined"
            data-tree-row
            :data-vault-collection="row.name"
            @click="props.browser.openCollection(row.name)"
          >
            <span class="grid min-w-0 flex-1">
              <span class="flex min-w-0 items-center gap-1.5">
                <Lock v-if="row.masked" class="size-3.5 shrink-0 text-muted-foreground" :aria-label="t('vaultBrowser.masked')" />
                <span class="truncate font-mono text-sm">{{ row.name }}</span>
              </span>
              <span class="truncate text-xs tabular-nums text-muted-foreground" data-vault-collection-facts>
                {{ row.kind === 'list' ? t('vaultBrowser.records', { count: row.count }, row.count) : t('vaultBrowser.single') }}
                · {{ formatBytes(row.approx_bytes) }}
              </span>
            </span>
            <Badge :variant="SCOPE_VARIANT[row.scope] ?? 'neutral'" class="shrink-0" :data-vault-scope="row.scope">
              {{ t(`vaultBrowser.scope.${row.scope}`) }}
            </Badge>
          </Button>
          <div
            v-if="props.nested && row.kind === 'list' && props.browser.collectionName.value === row.name"
            class="ml-2 border-l border-border pl-2"
          >
            <slot name="records" />
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
