<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { REQUISITE_ICONS, requisiteDetail, requisiteTitle } from '@/features/contact-edit'
import { useContactSummaries } from '@/shared/api/queries'
import { currencySymbol, formatDate } from '@/shared/lib/format'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * A tab of the picked contact on «Контакты» (board 850008): «Реквизиты» — the live requisites as the board's list rows
 * (a 40 px round icon, the requisite 16 Medium over its kind 14, 64 tall), or
 * «О контакте» — its kind, group, note, when it was added and how many operations it has.
 */
const props = defineProps<{ contact: Contact; tab: 'requisites' | 'about' }>()
const { t } = useI18n()
const summaries = useContactSummaries()
const accounts = computed(() => props.contact.accounts.filter((account) => account.active))
const facts = computed(() => {
  const summary = (summaries.data.value ?? []).find((entry) => entry.contact_id === props.contact.id)
  return [
    { key: 'kind', value: t(`contactKind.${props.contact.kind}`) },
    { key: 'group', value: props.contact.group || t('contactEditor.noGroup') },
    { key: 'operations', value: String(summary?.tx_count ?? 0) },
    { key: 'last', value: summary?.last_tx_at ? formatDate(summary.last_tx_at) : '—' },
    { key: 'added', value: formatDate(props.contact.created_at) },
    ...(props.contact.note ? [{ key: 'note', value: props.contact.note }] : []),
  ]
})
const subtitle = (account: ContactAccount) =>
  [t(`contactEditor.detail.${account.kind}`), requisiteDetail(account, currencySymbol)].filter(Boolean).join(' · ')
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <ul v-if="props.tab === 'requisites'" data-contacts-panel-requisites>
    <li v-for="account in accounts" :key="account.id" class="flex min-h-16 items-center gap-3 border-b border-border py-3">
      <IconBadge :icon="REQUISITE_ICONS[account.kind]" size="row" />
      <span class="grid min-w-0 flex-1">
        <span class="truncate text-base font-medium">{{ requisiteTitle(account) }}</span>
        <span class="truncate text-sm text-muted-foreground">{{ subtitle(account) }}</span>
      </span>
    </li>
    <li v-if="!accounts.length" class="py-3 text-sm text-muted-foreground">{{ t('contactEditor.noRequisites') }}</li>
  </ul>
  <ul v-else data-contacts-panel-about>
    <li v-for="fact in facts" :key="fact.key" :class="ROW">
      <span class="min-w-0 shrink-0 text-muted-foreground">{{ t(`contactsScreen.about.${fact.key}`) }}</span>
      <span class="min-w-0 truncate text-right font-medium">{{ fact.value }}</span>
    </li>
  </ul>
</template>
