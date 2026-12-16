<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBankActions } from '@/features/bank-op-review'
import { useBankRuleActions } from '@/features/bank-rule-edit'
import { useBankPushState } from '@/entities/bank-op'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { SectionState } from '@/shared/ui/section-state'
import { SwitchRow } from '@/shared/ui/switch-row'

import BankAccessCard from './parts/BankAccessCard.vue'
import BankAppsCard from './parts/BankAppsCard.vue'
import BankCardsCard from './parts/BankCardsCard.vue'
import SettingsCard from './parts/SettingsCard.vue'
import SettingsRow from './parts/SettingsRow.vue'
import BankDisclosureDialog from './sheets/BankDisclosureDialog.vue'

/**
 * Settings › «Учёт» › «Уведомления банков» (spec bank-push D6, D11): which apps are read and by
 * which rules, the system's access and whether it works, the app's own reminder, the accounts of the cards, deleting
 * everything. The first app goes on only after the window that says what is read and where it stays.
 */
const { t } = useI18n()
const query = useBankPushState()
const state = computed(() => query.data.value)
const { setBanks, openAccess, wipe } = useBankActions()
const onIds = computed(() => state.value?.banks.filter((bank) => bank.on).map((bank) => bank.id) ?? [])

const disclosureOpen = ref(false)
const wipeOpen = ref(false)
const { addApp } = useBankRuleActions()
const apps = useTemplateRef('apps')
/** What waits for the window that says what is read. */
let asked: () => void = () => undefined

function afterDisclosure(action: () => void) {
  if (onIds.value.length > 0) return action()
  asked = action
  disclosureOpen.value = true
}
/** The access is asked for once something is on; without it there is nothing to read. */
const askAccess = () => {
  if (!state.value?.granted) openAccess.mutate()
}
function toggle(id: string, on: boolean) {
  if (on) afterDisclosure(() => save([...onIds.value, id], askAccess))
  else save(onIds.value.filter((other) => other !== id))
}
const add = (app: BankApp) =>
  afterDisclosure(() =>
    addApp.mutate(
      { package: app.package, name: app.name },
      {
        onSuccess: async (id) => {
          await query.refetch()
          if (state.value?.granted) apps.value?.show(id)
          else askAccess()
        },
      },
    ),
  )
const save = (banks: string[], after?: () => void) =>
  setBanks.mutate({ banks, review_notice: state.value?.review_notice ?? true }, { onSuccess: after })
const remind = (on: boolean) => setBanks.mutate({ banks: onIds.value, review_notice: on })
function agree() {
  disclosureOpen.value = false
  asked()
}
</script>

<template>
  <SectionState :loading="query.isPending.value" :error="query.error.value" :rows="3" @retry="query.refetch()">
    <div v-if="state" class="grid items-start gap-4" data-settings-bank-push>
      <p v-if="!state.supported" class="text-sm text-muted-foreground" data-bank-unsupported>{{ t('bankPush.unsupported') }}</p>
      <template v-else>
        <BankAppsCard ref="apps" :banks="state.banks" :busy="setBanks.isPending.value || addApp.isPending.value" @toggle="toggle" @add="add" />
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
