<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { LoyaltyDialog } from '@/features/loyalty-edit'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/** «Программа» of a bonus account: its points, what one is worth and what burns; the row opens the programme's form. */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const open = ref(false)
const info = computed(() => props.store.loyalty)
const unit = computed(() => (info.value ? t(`loyaltyUnit.${info.value.unit}`) : ''))
const worth = computed(() => (info.value ? `${info.value.point_value} ${info.value.currency.toUpperCase()}` : ''))
</script>

<template>
  <SettingsCard v-if="info" :title="t('loyaltyEdit.title')" data-tour="account-settings-loyalty">
    <SettingsRow :label="t('loyalty.symbol')" :value="info.points_symbol" @click="open = true" />
    <SettingsRow :label="t('loyalty.pointValue')" :value="worth" @click="open = true" />
    <SettingsRow :label="t('bonuses.unit')" :value="unit" @click="open = true" />
    <SettingsRow v-if="info.expires_at" :label="t('loyalty.expiresAt')" :value="info.expires_at" @click="open = true" />
    <LoyaltyDialog v-model:open="open" :store="props.store" />
  </SettingsCard>
</template>
