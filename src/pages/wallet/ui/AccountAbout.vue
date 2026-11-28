<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { accountGroupOf, countsInLeftToday, useStoreAutomations } from '@/entities/store'
import { Card } from '@/shared/ui/card'

import { walletLocation } from '../lib/wallet-views'
import AccountCardHead from './AccountCardHead.vue'

/**
 * «О счёте» (board 386151): the account's kind, group, whether it counts in «Можно потратить» and how many
 * automations name it (opens the automations); «Изменить» opens its settings.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const automations = useStoreAutomations(toRef(() => props.store.id))

const group = computed(() => accountGroupOf(props.store))
/** The group leads to where Capital lists it (LINKS-AUDIT, Capital): the crypto screen, else Capital itself. */
const groupTo = computed(() => ({ name: group.value === 'crypto' ? 'capital-crypto' : 'money-wealth' }))
const rows = computed(() => [
  { key: 'kind', value: props.store.sub_type ? t(`subType.${props.store.sub_type}`) : t(`stores.kind.${props.store.kind}`) },
  { key: 'group', value: t(`accountsScreen.group.${group.value}`), to: groupTo.value },
  { key: 'leftToday', value: countsInLeftToday(props.store) ? t('accountScreen.about.yes') : t('accountScreen.about.no') },
])
const LINK_ROW = 'min-h-10 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
const rules = computed(() =>
  automations.value ? t('accountSettings.rules', { count: automations.value }, automations.value) : t('accountScreen.about.no'),
)
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="about" data-tour="account-about">
    <AccountCardHead
      :title="t('accountScreen.about.title')"
      :link="t('accountScreen.about.edit')"
      :to="walletLocation(props.store.id, 'settings')"
    />
    <div class="px-4 pb-3">
      <component
        :is="row.to ? RouterLink : 'div'"
        v-for="row in rows"
        :key="row.key"
        :to="row.to"
        :class="row.to ? [ROW, LINK_ROW] : ROW"
        :data-account-about="row.key"
      >
        <span class="text-muted-foreground">{{ t(`accountScreen.about.${row.key}`) }}</span>
        <span class="inline-flex min-w-0 items-center gap-0.5 font-medium">
          <span class="truncate">{{ row.value }}</span>
          <ChevronRight v-if="row.to" class="size-4 shrink-0 text-tertiary" />
        </span>
      </component>
      <RouterLink
        :to="{ name: 'automations' }"
        :class="[ROW, LINK_ROW]"
        data-account-automations
      >
        <span class="text-muted-foreground">{{ t('accountScreen.about.automations') }}</span>
        <span class="inline-flex min-w-0 items-center gap-0.5 font-medium">
          <span class="truncate">{{ rules }}</span>
          <ChevronRight class="size-4 shrink-0 text-tertiary" />
        </span>
      </RouterLink>
    </div>
  </Card>
</template>
