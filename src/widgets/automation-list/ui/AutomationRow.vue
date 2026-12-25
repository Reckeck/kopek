<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink, type RouteLocationRaw, useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { accountCurrency } from '@/shared/lib/account-currency'
import { useStoreCurrencies } from '@/shared/lib/use-store-currencies'
import { formatDayMonth } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import type { UiAction } from '@/shared/ui/context-menu'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { Switch } from '@/shared/ui/switch'
import { Interactive } from '@/shared/ui/interactive'

import { useMine } from '../model/use-mine'
import { mineEntity } from '../model/use-mine-menu'

/**
 * One row of «Мои автоматизации», the same on the automations page and on an account's card (Q103): the name (a «схема»
 * mark on a hand-built scheme, «необязательно» on an optional repeat — on a phone at the start of the second line, so
 * the name keeps its room — the sub-account it works on as `via`), how it runs and when next, the amount it moves,
 * its switch; a right click or a long press gives its menu (`actions`).
 */
const props = defineProps<{
  item: MineItem
  to: RouteLocationRaw
  actions: UiAction[]
  scheme?: boolean
  via?: string | null
  picked?: boolean
}>()
const { t } = useI18n()
const router = useRouter()
const { setActive } = useMine()

/** «само · 5 ноября», «ждёт «да»», «выключено». */
function subtitle(item: MineItem): string {
  if (!item.active) return t('automations.mine.off')
  // A price alert (Q116): «BTC выше» beside its price «90 000 $» — the price is in `currency`, the asset is watched.
  if (item.kind === 'alert' && item.asset && item.condition)
    return t('automationsManager.alertLine', { asset: item.asset.symbol, condition: t(`alert.${item.condition}`) })
  const mode = item.kind === 'alert' ? t('automations.mine.byPrice') : item.asks ? t('automations.mine.asks') : t('automations.mine.self')
  return item.next_at ? `${mode} · ${t('automations.mine.next', { date: formatDayMonth(item.next_at) })}` : mode
}
const storeCurrency = useStoreCurrencies()
/**
 * The amount's unit: an alert's price is in its `currency`, an operation's in its asset; a sum without one in its
 * account's currency, else the base one (Q130, as the scheme's «Что будет происходить» says it).
 */
const currencyOf = (item: MineItem) =>
  item.kind === 'alert' && item.currency
    ? item.currency
    : (item.asset?.symbol ?? accountCurrency(storeCurrency, item.from_store, item.to_store) ?? undefined)
const decimals = (amount: string) => (Number.isInteger(Number(amount)) ? 0 : 2)
</script>

<template>
  <EntityMenu
    :target="mineEntity(props.item)"
    :title="props.item.name"
    :description="subtitle(props.item)"
    :actions="props.actions"
    :open="() => void router.push(props.to)"
  >
    <li
      class="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0"
      :data-mine-row="props.item.kind"
      :data-mine-id="props.item.id"
      :aria-current="props.picked ? 'true' : undefined"
    >
      <Interactive as-child kind="row" bleed>
        <RouterLink :to="props.to" class="grid min-w-0 flex-1">
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate text-base font-medium">{{ props.item.name }}</span>
            <Badge v-if="props.scheme" variant="neutral" class="shrink-0" data-mine-scheme-mark>{{ t('fewerPages.mine.scheme') }}</Badge>
            <Badge v-if="props.item.optional" variant="neutral" class="shrink-0 max-sm:hidden" data-mine-optional-mark>{{ t('automation.optional.label') }}</Badge>
            <Badge v-if="props.via" variant="neutral" class="max-w-[45%] shrink-0 truncate" data-mine-via>{{ props.via }}</Badge>
          </span>
          <span class="truncate text-sm text-muted-foreground" :class="{ 'max-sm:whitespace-normal': props.item.optional }">
            <span v-if="props.item.optional" class="sm:hidden" data-mine-optional-line>{{ t('automation.optional.label').toLowerCase() }} · </span>{{ subtitle(props.item) }}
          </span>
        </RouterLink>
      </Interactive>
      <Money
        v-if="props.item.amount && props.item.asset"
        class="shrink-0 text-sm font-medium"
        :amount="props.item.amount"
        :currency="currencyOf(props.item)"
        :decimals="decimals(props.item.amount)"
        data-mine-amount
      />
      <Switch
        class="shrink-0"
        :model-value="props.item.active"
        :aria-label="t('automations.mine.toggle', { name: props.item.name })"
        @update:model-value="(value) => setActive(props.item, value)"
      />
    </li>
  </EntityMenu>
</template>
