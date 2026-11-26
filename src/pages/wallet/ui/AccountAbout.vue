<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { accountGroupOf, countsInLeftToday } from '@/entities/store'
import { Card } from '@/shared/ui/card'

import AccountCardHead from './AccountCardHead.vue'

/** «О счёте» (board 386151): the account's kind, group and whether it counts in «Можно потратить»; «Изменить» opens its settings. */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()

const rows = computed(() => [
  { key: 'kind', value: props.store.sub_type ? t(`subType.${props.store.sub_type}`) : t(`stores.kind.${props.store.kind}`) },
  { key: 'group', value: t(`accountsScreen.group.${accountGroupOf(props.store)}`) },
  { key: 'leftToday', value: countsInLeftToday(props.store) ? t('accountScreen.about.yes') : t('accountScreen.about.no') },
])
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="about" data-tour="account-about">
    <AccountCardHead
      :title="t('accountScreen.about.title')"
      :link="t('accountScreen.about.edit')"
      :to="{ name: 'wallet-settings', params: { id: props.store.id } }"
    />
    <dl class="px-4 pb-3">
      <div v-for="row in rows" :key="row.key" class="flex items-center justify-between gap-3 border-b border-border py-3 last:border-b-0 text-sm">
        <dt class="text-muted-foreground">{{ t(`accountScreen.about.${row.key}`) }}</dt>
        <dd class="truncate font-medium">{{ row.value }}</dd>
      </div>
    </dl>
  </Card>
</template>
