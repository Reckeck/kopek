<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { AutomationBackdateDialog } from '@/features/automation-backdate'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { useAccountAutomations, useAccountFilter } from '../model/use-account-automations'
import { useMineMenu } from '../model/use-mine-menu'
import AutomationRow from './AutomationRow.vue'

/**
 * «Мои автоматизации» (board 485854; owner, 28.11): everything that fires on its own, once each — a name, one line of
 * how it runs and a switch; a small «схема» mark on a hand-built node scheme (`schemes`). A rule or a repeat opens its
 * card (`?card=<id>`: the desktop's detail panel, the phone's sheet; the open row `aria-current`); a reminder and an
 * alert lead to their lists. `journalLink` puts «Журнал ›» in the head. The «Счёт» chip (`?account=`, Q103) leaves the
 * automations of that account and its sub-accounts, each of a sub-account marked with its name.
 */
const props = defineProps<{ journalLink?: boolean; schemes?: ReadonlySet<string> }>()
const { t } = useI18n()
const account = useAccountFilter()
const { list, rows, pending } = useAccountAutomations(account)
const route = useRoute()
const router = useRouter()
/** «Задним числом…» from a row's menu. */
const backdating = ref<MineItem | null>(null)
const backdateOpen = ref(false)
const menuOf = useMineMenu((item) => {
  backdating.value = item
  backdateOpen.value = true
})
/** «Изменить расписание» of the dialog (Q86): the card's «Изменить» — a repeat in «Регулярный платёж», a scheme on its page. */
function editBackdating() {
  const item = backdating.value
  if (!item) return
  if (item.kind === 'repeat') void router.push({ name: 'money-regular', query: { edit: item.id } })
  else void router.push({ name: 'automation-rule', params: { id: item.id } })
}

/** A rule opens its card («Automation — done», board 478859; the editor from its «⋯»); a reminder and an alert lead to their lists. */
function target(item: MineItem) {
  if (item.kind === 'reminder') return { name: 'money-regular', query: { view: 'reminders' } }
  if (item.kind === 'alert') return { name: 'automations-alerts' }
  return { query: { ...route.query, rule: undefined, card: item.id } }
}

/** The automation whose card is open. */
const picked = (item: MineItem) => (item.kind === 'scheme' || item.kind === 'repeat') && route.query.card === item.id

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
      :loading="pending"
      :error="list.error.value"
      :empty="!rows.length"
      :empty-title="t('automations.mine.empty.title')"
      :empty-description="t('automations.mine.empty.phone')"
      :rows="4"
      @retry="list.refetch()"
    >
      <ul class="px-4 pb-1.5">
        <!-- A right click (a long press on touch): «Открыть» as the row, on/off, run now, then the card's actions. -->
        <AutomationRow
          v-for="row in rows"
          :key="`${row.item.kind}-${row.item.id}`"
          :item="row.item"
          :via="row.via"
          :to="target(row.item)"
          :actions="menuOf(row.item)"
          :scheme="props.schemes?.has(row.item.id)"
          :picked="picked(row.item)"
        />
      </ul>
    </SectionState>
    <AutomationBackdateDialog v-if="backdating" v-model:open="backdateOpen" :automation-id="backdating.id" :name="backdating.name" :edit-schedule="editBackdating" />
  </Card>
</template>
