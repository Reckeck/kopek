<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { Switch } from '@/shared/ui/switch'

import { accountFacts } from '../lib/account-facts'
import { useAccountAutomations } from '../model/use-account-automations'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Учёт» of board 1025421: where the account counts and its automations. The vault keeps no switch
 * of its own for these yet, so each shows what the group already implies and cannot be flipped here.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const router = useRouter()

const facts = computed(() => accountFacts(props.store))
const switches = computed(() => [
  { key: 'leftToday', on: facts.value.leftToday },
  { key: 'home', on: facts.value.home },
  { key: 'capital', on: facts.value.capital },
])
const automations = useAccountAutomations(toRef(() => props.store.id))
const rules = computed(() => (automations.value ? t('accountSettings.rules', { count: automations.value }, automations.value) : ''))
</script>

<template>
  <SettingsCard :title="t('accountSettings.accounting')" data-tour="account-settings-accounting">
    <div
      v-for="entry in switches"
      :key="entry.key"
      class="flex items-center justify-between gap-3 border-b border-border py-3"
    >
      <label :for="`account-${entry.key}`" class="truncate text-base font-medium">{{ t(`accountSettings.${entry.key}`) }}</label>
      <Switch
        :id="`account-${entry.key}`"
        :model-value="entry.on"
        disabled
        class="disabled:cursor-default disabled:opacity-100"
      />
    </div>
    <SettingsRow :label="t('accountSettings.automations')" :value="rules" @click="router.push({ name: 'automations' })" />
  </SettingsCard>
</template>
