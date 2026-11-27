<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { accountGroupOf } from '@/entities/store'
import { currencySymbol } from '@/shared/lib/format'

import { normalizeColor } from '../../lib/account-colors'
import { accountCurrency } from '../../lib/account-facts'
import ColorNoteDialog from './ColorNoteDialog.vue'
import FieldDialog from './FieldDialog.vue'
import GroupPicker from './GroupPicker.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Общее» of board 1025421: the name, the kind with its currency, the group, the colour and note; each row
 * opens its sheet. «Вид» opens the change of kind (`change`), which lives with the danger zone.
 */
const props = defineProps<{ overview: StoreOverview }>()
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()

const store = computed(() => props.overview.store)
const nameOpen = ref(false)
const colorNoteOpen = ref(false)
const color = computed(() => normalizeColor(store.value.color))
/** «Цвет и заметка»: the note's first line, else «Цвет» when only a colour is set, else «Нет». */
const colorNote = computed(() => {
  const note = store.value.note.trim().split('\n')[0]
  if (note) return note
  return color.value ? t('accountSettings.color') : t('accountSettings.none')
})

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
    <SettingsRow :label="t('accountSettings.name')" :value="store.name" @click="nameOpen = true" />
    <SettingsRow :label="t('accountSettings.kind')" :value="kind" @click="emit('change')" />
    <GroupPicker :store="store" :value="groupLabel" :fixed="fixedGroup" />
    <SettingsRow
      :label="t('accountSettings.colorNote')"
      :value="colorNote"
      :swatch="color || undefined"
      data-account-color-note
      @click="colorNoteOpen = true"
    />
    <FieldDialog v-model:open="nameOpen" :store="store" />
    <ColorNoteDialog v-model:open="colorNoteOpen" :store="store" />
  </SettingsCard>
</template>
