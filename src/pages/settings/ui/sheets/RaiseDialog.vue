<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Info, RefreshCw, Shield } from 'lucide-vue-next'

import { useSecurityState } from '@/shared/api/security-state'
import { required, useFormValidation } from '@/shared/lib/form'
import { cryptoPasswordOk } from '@/shared/lib/vault-password'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Input } from '@/shared/ui/input'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { RAISE_STAGES, type StageState, stageState } from '../../lib/raise'
import { useRaise } from '../../model/use-raise'
import StrengthMeter from '../parts/StrengthMeter.vue'

/**
 * «Переход на уровень 3» (boards 395024, 1037563): first the current secret and the new 16-character password, then
 * the three stages — the copy, the re-encryption with its bar, the check — and the warning not to close the app.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { stage, run, percent } = useRaise()
const security = useSecurityState()
const plain = computed(() => security.data.value?.level === 'ledger')
const currentLabel = computed(() =>
  security.data.value?.level === 'pin' ? t('settingsScreen.raise.currentPin') : t('settingsScreen.raise.currentPassword'),
)

const current = ref('')
const next = ref('')
const repeat = ref('')
const started = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  current.value = ''
  next.value = ''
  repeat.value = ''
  started.value = false
  run.reset()
})
const form = useFormValidation(
  () => ({
    current: plain.value ? null : required(current.value),
    next: required(next.value) ?? (cryptoPasswordOk(next.value) ? null : t('settingsScreen.raise.tooWeak')),
    repeat: required(repeat.value) ?? (repeat.value !== next.value ? t('settingsScreen.password.mismatch') : null),
  }),
  { resetOn: open },
)
function submit() {
  started.value = true
  run.mutate(
    { current: plain.value ? '' : current.value, next: next.value },
    {
      onSuccess: () => (open.value = false),
      onError: () => (started.value = false),
    },
  )
}

/** Board 1037563: the copy says how it opens, the running stage its percent, the check what it will do. */
function stageHint(id: RaiseStage, state: StageState) {
  if (state === 'done') return id === 'backup' ? t('settingsScreen.raise.backupDone') : t('settingsScreen.raise.done')
  if (state === 'running') return t('settingsScreen.raise.runningPercent', { percent: percent.value })
  return id === 'verify' ? t('settingsScreen.raise.verifyHint') : t('settingsScreen.raise.waiting')
}
const ICONS = { backup: Check, reencrypt: RefreshCw, verify: Shield } as const
const stages = computed(() =>
  RAISE_STAGES.map((id) => {
    const state = stageState(id, stage.value, run.isSuccess.value)
    return { id, state, icon: ICONS[id], title: t(`settingsScreen.raise.${id}`), hint: stageHint(id, state) }
  }),
)
</script>

<template>
  <Dialog v-model:open="open" :title="t('settingsScreen.raise.title')" size="sheet" plain overlay="settings-raise">
    <form v-if="!started" class="grid gap-4" novalidate data-settings-raise @submit.prevent="form.submit(submit, $event)">
      <p class="text-sm text-muted-foreground">{{ t('settingsScreen.raise.lead') }}</p>
      <FormField v-if="!plain" for="settings-raise-current" :label="currentLabel" required :error="form.error('current')">
        <Input id="settings-raise-current" v-model="current" type="password" autocomplete="current-password" />
      </FormField>
      <FormField for="settings-raise-new" :label="t('settingsScreen.password.new')" required :error="form.error('next')">
        <Input id="settings-raise-new" v-model="next" type="password" autocomplete="new-password" />
        <StrengthMeter :password="next" />
      </FormField>
      <FormField for="settings-raise-repeat" :label="t('settingsScreen.password.repeat')" required :error="form.error('repeat')">
        <Input id="settings-raise-repeat" v-model="repeat" type="password" autocomplete="new-password" />
      </FormField>
      <Button type="submit" size="lg" class="w-full">{{ t('settingsScreen.raise.start') }}</Button>
    </form>
    <div v-else class="grid gap-3" data-settings-raise-run>
      <div v-for="item in stages" :key="item.id" class="grid gap-3 border-b border-border pb-3 last:border-b-0">
        <div class="flex items-center gap-3">
          <IconBadge :icon="item.icon" size="md" />
          <div class="grid min-w-0">
            <span class="font-medium">{{ item.title }}</span>
            <span class="text-sm text-muted-foreground">{{ item.hint }}</span>
          </div>
        </div>
        <ProgressBar v-if="item.state === 'running'" :value="percent" size="sm" :label="item.title" />
      </div>
      <p class="flex gap-3 rounded-md bg-warning-soft px-4 py-3 text-sm">
        <Info class="mt-0.5 size-4.5 shrink-0 text-warning" />
        {{ t('settingsScreen.raise.keepOpen') }}
      </p>
    </div>
  </Dialog>
</template>
