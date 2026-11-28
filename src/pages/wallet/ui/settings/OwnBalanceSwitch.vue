<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { isGroupOnly } from '@/shared/lib/store-group'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useGroupOnly } from '../../model/use-group-only'
import OwnBalanceHint from '../OwnBalanceHint.vue'

/**
 * Q61 in «Учёт»: «Свои деньги на основном счёте». Off, the account is only a group of its sub-accounts («Основной»
 * leaves «Субсчета»); turning it off with money on the account opens the hint with «Перевести» instead.
 */
const props = defineProps<{ overview: StoreOverview }>()
const { t } = useI18n()
const { set, blocked, moveOut, pending } = useGroupOnly(toRef(() => props.overview))
const holdsOwn = computed({
  get: () => !isGroupOnly(props.overview.store),
  set: (on: boolean) => set(!on),
})
</script>

<template>
  <div data-tour="account-settings-own-balance">
    <SwitchRow
      id="account-own-balance"
      v-model="holdsOwn"
      plain
      label-class="text-base font-medium"
      class="py-3"
      :label="t('groupOnly.setting')"
      :hint="t('groupOnly.settingHint')"
      :disabled="pending"
    />
    <OwnBalanceHint v-model:open="blocked" @move="moveOut" />
  </div>
</template>
