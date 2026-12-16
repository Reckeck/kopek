<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBankActions } from '@/features/bank-op-review'
import { useBankPushState } from '@/entities/bank-op'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { SectionState } from '@/shared/ui/section-state'
import { SwitchRow } from '@/shared/ui/switch-row'

import BankAccessCard from './parts/BankAccessCard.vue'
import BankCardsCard from './parts/BankCardsCard.vue'
import SettingsCard from './parts/SettingsCard.vue'
import SettingsRow from './parts/SettingsRow.vue'
import BankDisclosureDialog from './sheets/BankDisclosureDialog.vue'

/**
 * Settings › «Учёт» › «Уведомления банков» (spec bank-push D6, D11): which banks are read, the system's access and
 * whether it works, the app's own reminder, the accounts of the cards, deleting everything. The first bank goes on only after the window that
 * says what is read and where it stays.
 */
const { t } = useI18n()
const query = useBankPushState()
const state = computed(() => query.data.value)
const { setBanks, openAccess, wipe } = useBankActions()
const onIds = computed(() => state.value?.banks.filter((bank) => bank.on).map((bank) => bank.id) ?? [])

const disclosureOpen = ref(false)
const wipeOpen = ref(false)
const asked = ref('')

function toggle(id: string, on: boolean) {
  if (on && onIds.value.length === 0) {
    asked.value = id
    disclosureOpen.value = true
    return
  }
  save(on ? [...onIds.value, id] : onIds.value.filter((other) => other !== id))
}
const save = (banks: string[], after?: () => void) =>
  setBanks.mutate({ banks, review_notice: state.value?.review_notice ?? true }, { onSuccess: after })
const remind = (on: boolean) => setBanks.mutate({ banks: onIds.value, review_notice: on })
function agree() {
  disclosureOpen.value = false
  save([asked.value], () => {
    if (!state.value?.granted) openAccess.mutate()
  })
}
</script>

<template>
  <SectionState :loading="query.isPending.value" :error="query.error.value" :rows="3" @retry="query.refetch()">
    <div v-if="state" class="grid items-start gap-4" data-settings-bank-push>
      <p v-if="!state.supported" class="text-sm text-muted-foreground" data-bank-unsupported>{{ t('bankPush.unsupported') }}</p>
      <template v-else>
        <SettingsCard :title="t('bankPush.banks.title')" data-tour="bank-push-banks">
          <div v-for="bank in state.banks" :key="bank.id" class="py-2">
            <SwitchRow
              :id="`bank-push-${bank.id}`"
              plain
              label-class="text-base font-medium"
              :label="bank.name"
              :hint="t(bank.reads ? 'bankPush.banks.reads' : 'bankPush.banks.textOnly')"
              :model-value="bank.on"
              :disabled="setBanks.isPending.value"
              :data-bank-switch="bank.id"
              @update:model-value="(on: boolean) => toggle(bank.id, on)"
            />
          </div>
        </SettingsCard>
        <BankAccessCard v-if="onIds.length > 0" :state="state" data-tour="bank-push-access" @open="openAccess.mutate()" />
        <SettingsCard v-if="onIds.length > 0" data-tour="bank-push-notice">
          <div class="py-2">
            <SwitchRow
              id="bank-push-notice"
              plain
              label-class="text-base font-medium"
              :label="t('bankPush.notice.title')"
              :hint="t('bankPush.notice.hint')"
              :model-value="state.review_notice"
              :disabled="setBanks.isPending.value"
              data-bank-notice
              @update:model-value="remind"
            />
          </div>
        </SettingsCard>
        <BankCardsCard />
        <SettingsCard>
          <SettingsRow :label="t('bankPush.inboxLink')" :to="{ name: 'money-operations', query: { view: 'bank' } }" />
        </SettingsCard>
        <Button variant="outline" class="justify-self-start" data-bank-wipe @click="wipeOpen = true">{{ t('bankPush.wipe.open') }}</Button>
      </template>
      <BankDisclosureDialog v-model:open="disclosureOpen" :granted="state.granted" @agree="agree" />
      <ConfirmDialog
        v-model:open="wipeOpen"
        :title="t('bankPush.wipe.title')"
        :description="t('bankPush.wipe.body')"
        :pending="wipe.isPending.value"
        overlay="bank-wipe"
        @confirm="wipe.mutate(undefined, { onSuccess: () => (wipeOpen = false) })"
      />
    </div>
  </SectionState>
</template>
