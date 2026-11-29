<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Switch } from '@/shared/ui/switch'

import { accountFacts } from '../../lib/account-facts'
import OwnBalanceSwitch from './OwnBalanceSwitch.vue'
import SettingsCard from './SettingsCard.vue'

/**
 * «Учёт» of board 1025421: where the account counts. Its automations have a card of their own below (Q103). The vault keeps no switch
 * of its own for these yet, so each shows what the group already implies and cannot be flipped here.
 */
const props = defineProps<{ store: Store; overview?: StoreOverview }>()
const { t } = useI18n()

const facts = computed(() => accountFacts(props.store))
const switches = computed(() => [
  { key: 'leftToday', on: facts.value.leftToday },
  { key: 'home', on: facts.value.home },
  { key: 'capital', on: facts.value.capital },
])
const ownSwitch = computed(() => Boolean(props.overview && (props.overview.children.length || props.store.group_only)))
</script>

<template>
  <SettingsCard :title="t('accountSettings.accounting')" data-tour="account-settings-accounting">
    <OwnBalanceSwitch v-if="ownSwitch && props.overview" :overview="props.overview" />
    <div
      v-for="entry in switches"
      :key="entry.key"
      class="flex items-center justify-between gap-3 py-3"
    >
      <label :for="`account-${entry.key}`" class="truncate text-base font-medium">{{ t(`accountSettings.${entry.key}`) }}</label>
      <Switch
        :id="`account-${entry.key}`"
        :model-value="entry.on"
        disabled
        class="disabled:cursor-default disabled:opacity-100"
      />
    </div>
  </SettingsCard>
</template>
