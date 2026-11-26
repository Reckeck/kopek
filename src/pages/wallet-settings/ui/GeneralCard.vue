<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { accountGroupOf } from '@/entities/store'
import { currencySymbol } from '@/shared/lib/format'

import { accountCurrency } from '../lib/account-facts'
import FieldDialog from './FieldDialog.vue'
import GroupPicker from './GroupPicker.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Общее» of board 1025421: the name, the kind with its currency, the group and the note; each row
 * opens its sheet. «Вид» opens the change of kind (`change`), which lives with the danger zone.
 */
const props = defineProps<{ overview: StoreOverview }>()
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()

const store = computed(() => props.overview.store)
const field = ref<'name' | 'note'>('name')
const fieldOpen = ref(false)
function edit(which: 'name' | 'note') {
  field.value = which
  fieldOpen.value = true
}

const currency = computed(() => accountCurrency(props.overview))
const kind = computed(() => {
  const label = store.value.sub_type ? t(`subType.${store.value.sub_type}`) : t(`stores.kind.${store.value.kind}`)
  return `${label} · ${currencySymbol(currency.value)}`
})
const group = computed(() => accountGroupOf(store.value))
const fixedGroup = computed(() => group.value === 'crypto' || group.value === 'property')
const groupLabel = computed(() =>
  fixedGroup.value ? t(`accountsScreen.group.${group.value}`) : t(`purpose.${store.value.purpose}`),
)
</script>

<template>
  <SettingsCard :title="t('accountSettings.general')" data-tour="account-settings-general">
    <SettingsRow :label="t('accountSettings.name')" :value="store.name" @click="edit('name')" />
    <SettingsRow :label="t('accountSettings.kind')" :value="kind" @click="emit('change')" />
    <GroupPicker :store="store" :value="groupLabel" :fixed="fixedGroup" />
    <SettingsRow :label="t('accountSettings.colorNote')" :value="store.note || t('accountSettings.none')" @click="edit('note')" />
    <FieldDialog v-model:open="fieldOpen" :store="store" :field="field" />
  </SettingsCard>
</template>
