<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BellPlus, ChevronRight } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonthShort } from '@/shared/lib/format'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { useEntityMenu } from '@/shared/ui/entity-link'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'
import { ListRow } from '@/shared/ui/list-row'
import { interactiveVariants } from '@/shared/ui/interactive'

import { type DebtRow, debtSide, debtTone } from '../lib/people-balances'
import { useWeekReminder } from '../model/use-week-reminder'

/**
 * A person on «Балансы» (board 847604, list row «Leading=Avatar»: padding 12/16, avatar 40, title 16, line 14, sum 16,
 * chevron 18). The line says which way the debt goes and what it is for; the board's «должен вам» needs the person's
 * gender, so it reads «вам должны»; the contacts list passes its own `line`. A link to the person, or with `select` a button that picks them for the panel.
 * `compact` (owner 27.11, Q34 «Люди»): a 56 px row, avatar 36, Body 14 / Caption 12, no chevron beside the coloured sum;
 * `picked` marks the person open in the panel; `noChevron` drops the `›` (the contacts list, owner 13.12: the row opens the contact, «⋯» stays).
 */
const props = defineProps<{ row: DebtRow; currency: string; select?: boolean; line?: string; compact?: boolean; picked?: boolean; noChevron?: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()

const subtitle = computed(() => {
  if (props.line !== undefined) return props.line
  const side = t(`peopleScreen.side.${debtSide(props.row.net)}`)
  const due = props.row.due ? t('peopleScreen.until', { date: formatDayMonthShort(`${props.row.due}T12:00:00`) }) : ''
  const detail = props.row.note || due
  return detail ? `${side} · ${detail}` : side
})
/** A contact with no debt either way (the contacts list) shows no sum. */
const hasDebt = computed(() => props.row.receivable !== 0 || props.row.payable !== 0)
const router = useRouter()
/** The right click: «Открыть» does what the row does — picks the person for the panel or opens their page. */
function openRow() {
  if (props.select) emit('select', props.row.id)
  else void router.push({ name: 'people-contact', params: { id: props.row.id } })
}
const remind = useWeekReminder()
/** «Напомнить через неделю» (owner 28.11): only while the person owes you. */
const actions = computed((): UiAction[] => [
  {
    id: 'remind-week',
    label: t('peopleScreen.remindWeek'),
    icon: BellPlus,
    hidden: props.row.net <= 0,
    run: () => remind.mutate({ name: props.row.name, amount: props.row.net, currency: props.currency }),
  },
])
const menuOf = useEntityMenu()
const more = () => menuOf({ kind: 'contact', id: props.row.id }, props.row.name, { actions: actions.value, open: openRow })
const showChevron = computed(() => !props.compact && !props.noChevron)
const size = computed(() => (props.compact ? 'default' : 'large'))
const avatar = computed(() => (props.compact ? 'md' : 'row'))
const ROW_CLASS = `flex w-full items-center gap-3 px-4 ${interactiveVariants({ kind: 'row' })}`
</script>

<template>
  <EntityMenu :target="{ kind: 'contact', id: props.row.id }" :title="props.row.name" :description="subtitle" :actions="actions" :open="openRow">
  <div class="flex min-w-0 items-center" :class="props.picked && 'bg-muted/60'">
  <Button
    v-if="props.select"
    variant="row"
    size="block"
    :class="[ROW_CLASS, 'min-w-0 flex-1 rounded-none py-0']"
    :aria-current="props.picked || undefined"
    :data-debt-row="props.row.id"
    @click="emit('select', props.row.id)"
  >
    <ListRow class="min-w-0 flex-1 text-left" :size="size" :title="props.row.name" :subtitle="subtitle" :tone="debtTone(props.row.net)">
      <template #leading><InitialsAvatar :name="props.row.name" :size="avatar" /></template>
      <template v-if="hasDebt" #value><Money :amount="Math.abs(props.row.net)" :currency="props.currency" :decimals="0" /></template>
    </ListRow>
    <ChevronRight v-if="showChevron" class="size-4.5 shrink-0 text-muted-foreground" />
  </Button>
  <RouterLink v-else :to="{ name: 'people-contact', params: { id: props.row.id } }" :class="[ROW_CLASS, 'min-w-0 flex-1']" :data-debt-row="props.row.id">
    <ListRow class="min-w-0 flex-1" :size="size" :title="props.row.name" :subtitle="subtitle" :tone="debtTone(props.row.net)">
      <template #leading><InitialsAvatar :name="props.row.name" :size="avatar" /></template>
      <template v-if="hasDebt" #value><Money :amount="Math.abs(props.row.net)" :currency="props.currency" :decimals="0" /></template>
    </ListRow>
    <ChevronRight v-if="showChevron" class="size-4.5 shrink-0 text-muted-foreground" />
  </RouterLink>
  <span class="mr-2 shrink-0" data-debt-row-more data-tour="debt-row-more">
    <ActionMenu :actions="more()" :label="t('peopleScreen.rowMenu')" :sheet="{ title: props.row.name, description: subtitle }" />
  </span>
  </div>
  </EntityMenu>
</template>
