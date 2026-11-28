<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { AutomationBackdateDialog } from '@/features/automation-backdate'
import { formatDayMonth } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { SectionState } from '@/shared/ui/section-state'
import { Switch } from '@/shared/ui/switch'

import { useMine } from '../model/use-mine'
import { mineEntity, useMineMenu } from '../model/use-mine-menu'

/**
 * «Мои автоматизации» (board 485854; owner, 28.11): everything that fires on its own, once each — a name, one line of
 * how it runs and a switch; a small «схема» mark on a hand-built node scheme (`schemes`). A rule or a repeat opens its
 * card (`?card=<id>`: the desktop's detail panel, the phone's sheet; the open row `aria-current`); a reminder and an
 * alert lead to their lists. `journalLink` puts «Журнал ›» in the head.
 */
const props = defineProps<{ journalLink?: boolean; schemes?: ReadonlySet<string> }>()
const { t } = useI18n()
const { list, items, setActive } = useMine()
const route = useRoute()
const router = useRouter()
/** «Запустить задним числом…» from a row's menu. */
const backdating = ref<MineItem | null>(null)
const backdateOpen = ref(false)
const menuOf = useMineMenu((item) => {
  backdating.value = item
  backdateOpen.value = true
})

/** A rule opens its card («Automation — done», board 478859; the editor from its «⋯»); a reminder and an alert lead to their lists. */
function target(item: MineItem) {
  if (item.kind === 'reminder') return { name: 'money-regular', query: { view: 'reminders' } }
  if (item.kind === 'alert') return { name: 'automations-alerts' }
  return { query: { ...route.query, rule: undefined, card: item.id } }
}

/** The automation whose card is open. */
const picked = (item: MineItem) => (item.kind === 'scheme' || item.kind === 'repeat') && route.query.card === item.id

/** «само · 5 ноября», «ждёт «да»», «выключено». */
function subtitle(item: MineItem): string {
  if (!item.active) return t('automations.mine.off')
  const mode = item.kind === 'alert' ? t('automations.mine.byPrice') : item.asks ? t('automations.mine.asks') : t('automations.mine.self')
  return item.next_at ? `${mode} · ${t('automations.mine.next', { date: formatDayMonth(item.next_at) })}` : mode
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="automations-list">
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
      <h2 class="text-base font-medium">{{ t('fewerPages.mine.title') }}</h2>
      <RouterLink
        v-if="props.journalLink"
        :to="{ name: 'automations-journal' }"
        class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground
          focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-mine-journal
      >
        {{ t('automations.tab.journal') }}
        <ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <SectionState
      :loading="list.isPending.value"
      :error="list.error.value"
      :empty="!items.length"
      :empty-title="t('automations.mine.empty.title')"
      :empty-description="t('automations.mine.empty.phone')"
      :rows="4"
      @retry="list.refetch()"
    >
      <ul class="px-4 pb-1.5">
        <!-- A right click (a long press on touch): «Открыть» as the row, on/off, run now, then the card's actions. -->
        <EntityMenu
          v-for="item in items"
          :key="`${item.kind}-${item.id}`"
          :target="mineEntity(item)"
          :title="item.name"
          :description="subtitle(item)"
          :actions="menuOf(item)"
          :open="() => void router.push(target(item))"
        >
        <li
          class="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0"
          :data-mine-row="item.kind"
          :aria-current="picked(item) ? 'true' : undefined"
        >
          <RouterLink
            :to="target(item)"
            class="grid min-w-0 flex-1 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span class="flex min-w-0 items-center gap-2">
              <span class="truncate text-base font-medium">{{ item.name }}</span>
              <Badge v-if="props.schemes?.has(item.id)" variant="neutral" class="shrink-0" data-mine-scheme-mark>
                {{ t('fewerPages.mine.scheme') }}
              </Badge>
            </span>
            <span class="text-sm text-muted-foreground">{{ subtitle(item) }}</span>
          </RouterLink>
          <Switch
            class="shrink-0"
            :model-value="item.active"
            :aria-label="t('automations.mine.toggle', { name: item.name })"
            @update:model-value="(value) => setActive(item, value)"
          />
        </li>
        </EntityMenu>
      </ul>
    </SectionState>
    <AutomationBackdateDialog v-if="backdating" v-model:open="backdateOpen" :automation-id="backdating.id" :name="backdating.name" />
  </Card>
</template>
