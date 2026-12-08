<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { accountGroupOf, isRentedProperty, propertyKindOf } from '@/entities/store'
import { currencySymbol } from '@/shared/lib/format'

import { normalizeColor } from '../../lib/account-colors'
import { accountCurrency } from '../../lib/account-facts'
import { usePropertyValues } from '../../model/use-property-values'
import ColorNoteDialog from './ColorNoteDialog.vue'
import CurrencyRow from './CurrencyRow.vue'
import PropertyDialog from '../property/PropertyDialog.vue'
import FieldDialog from './FieldDialog.vue'
import GroupPicker from './GroupPicker.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Общее» of board 1025421: the name, the group, the colour and note; each row opens its sheet. The change of the
 * account's kind has one door, the danger zone (owner 07.12); a property's «Вид» is its own dialog of kind and facts.
 * A group that the kind fixes (crypto, property) has no row.
 */
const props = defineProps<{ overview: StoreOverview }>()
const { t } = useI18n()

const store = computed(() => props.overview.store)
const nameOpen = ref(false)
const colorNoteOpen = ref(false)
/** A property's «Вид» is its kind and facts (Q75): its own dialog. */
const isProperty = computed(() => store.value.kind === 'property' && !store.value.parent_id && Boolean(store.value.property))
const propertyOpen = ref(false)
const { bought } = usePropertyValues(() => store.value.id, isProperty)
const color = computed(() => normalizeColor(store.value.color))
/** «Цвет и заметка»: the note's first line, else «Цвет» when only a colour is set, else «Нет». */
const colorNote = computed(() => {
  const note = store.value.note.trim().split('\n')[0]
  if (note) return note
  return color.value ? t('accountSettings.color') : t('accountSettings.none')
})

const currency = computed(() => accountCurrency(props.overview))
/** «Вид · валюта»; a property names its kind (Q75) and no currency — its thing is not money. */
const kind = computed(() => {
  const { property, sub_type: subType, kind: storeKind } = store.value
  if (storeKind === 'property' && property && !subType) return t(`propertyCategory.${propertyKindOf(property.category)}`)
  const label = subType ? t(`subType.${subType}`) : t(`stores.kind.${storeKind}`)
  return `${label} · ${currencySymbol(currency.value)}`
})
/** Q72: cash and an unbound bank account choose the currency they are kept in; a bound one has its binding's. */
const keepsCurrency = computed(() => {
  const { kind, binding } = store.value
  return (kind === 'bank' || kind === 'cash') && !(typeof binding === 'object' && binding && 'asset' in binding)
})
/** A rented home's header and «Аренда» card already say what it is: no «Вид», no fixed «Группа» (owner 07.12). */
const rented = computed(() => !store.value.parent_id && isRentedProperty(store.value.property))
const group = computed(() => accountGroupOf(store.value))
const fixedGroup = computed(() => group.value === 'crypto' || group.value === 'property')
// A debt and a bonus programme are not money of any group («Повседневные», «Вложения»): no group row.
const groupless = computed(() => store.value.kind === 'liability' || store.value.kind === 'loyalty')
const groupLabel = computed(() =>
  fixedGroup.value ? t(`accountsScreen.group.${group.value}`) : t(`purpose.${store.value.purpose}`),
)
</script>

<template>
  <SettingsCard :title="t('accountSettings.general')" data-tour="account-settings-general">
    <SettingsRow :label="t('accountSettings.name')" :value="store.name" @click="nameOpen = true" />
    <SettingsRow v-if="isProperty && !rented" :label="t('accountSettings.kind')" :value="kind" data-account-kind-row @click="propertyOpen = true" />
    <CurrencyRow v-if="keepsCurrency" :overview="props.overview" />
    <GroupPicker v-if="!fixedGroup && !groupless" :store="store" :value="groupLabel" />
    <SettingsRow
      :label="t('accountSettings.colorNote')"
      :value="colorNote"
      :swatch="color || undefined"
      data-account-color-note
      @click="colorNoteOpen = true"
    />
    <FieldDialog v-model:open="nameOpen" :store="store" />
    <ColorNoteDialog v-model:open="colorNoteOpen" :store="store" />
    <PropertyDialog v-if="isProperty" v-model:open="propertyOpen" :store="store" :purchase-tx="bought?.tx_id" />
  </SettingsCard>
</template>
