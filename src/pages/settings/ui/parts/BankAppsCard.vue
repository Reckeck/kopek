<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { pluralForm } from '@/shared/lib/plural-form'
import { Button } from '@/shared/ui/button'
import { SwitchRow } from '@/shared/ui/switch-row'

import BankAppDialog from '../sheets/BankAppDialog.vue'
import BankAppsDialog from '../sheets/BankAppsDialog.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/** Which apps are read: the bank this version knows and those the user added, each with a window of its texts and rules. */
const props = defineProps<{ banks: BankPushBank[]; busy: boolean }>()
const emit = defineEmits<{ toggle: [id: string, on: boolean]; add: [app: BankApp] }>()
const { t, locale } = useI18n()

const picking = ref(false)
const added = computed(() => props.banks.map((bank) => bank.id))
function pick(app: BankApp) {
  picking.value = false
  emit('add', app)
}

const shownId = ref('')
const shown = computed(() => props.banks.find((bank) => bank.id === shownId.value))
const windowOpen = ref(false)
function show(id: string) {
  shownId.value = id
  windowOpen.value = true
}
defineExpose({ show })
const rulesOf = (bank: BankPushBank) => {
  const count = bank.rules.length
  return count ? t(`bankRule.rules.count.${pluralForm(count, locale.value)}`, { count }) : t('bankRule.rules.none')
}
</script>

<template>
  <SettingsCard :title="t('bankPush.banks.title')" data-tour="bank-push-banks">
    <div v-for="bank in props.banks" :key="bank.id" class="py-2">
      <SwitchRow
        :id="`bank-push-${bank.id}`"
        plain
        label-class="text-base font-medium"
        :label="bank.name"
        :hint="t(bank.reads ? 'bankPush.banks.reads' : 'bankPush.banks.textOnly')"
        :model-value="bank.on"
        :disabled="props.busy"
        :data-bank-switch="bank.id"
        @update:model-value="(on: boolean) => emit('toggle', bank.id, on)"
      />
      <SettingsRow v-if="bank.on" :label="t('bankRule.open')" :value="rulesOf(bank)" :muted="bank.rules.length === 0" :data-bank-open="bank.id" @click="show(bank.id)" />
    </div>
    <div class="py-3">
      <Button variant="outline" size="sm" :disabled="props.busy" data-tour="bank-push-add" data-bank-add @click="picking = true">
        <Plus />{{ t('bankRule.apps.add') }}
      </Button>
    </div>
    <BankAppsDialog v-model:open="picking" :added="added" @pick="pick" />
    <BankAppDialog v-if="shown" v-model:open="windowOpen" :bank="shown" />
  </SettingsCard>
</template>
