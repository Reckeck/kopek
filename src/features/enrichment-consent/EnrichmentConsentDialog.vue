<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation } from '@tanstack/vue-query'

import { useSettingsStore } from '@/shared/store/settings'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog } from '@/shared/ui/dialog'
import { Label } from '@/shared/ui/label'

/**
 * «Узнать комиссию из сети?» (boards 396709 phone, 1039096 desktop): what leaves and who sees it, «Больше не
 * спрашивать», then «Узнать» and «Не сейчас». «Узнать» turns the lookup on; «Не сейчас» with the box ticked turns it
 * off for good, without it the question stays open.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const settings = useSettingsStore()
const remember = ref(false)
watch(open, (isOpen) => {
  if (isOpen) remember.value = false
})

const answer = useMutation({
  mutationFn: (consent: boolean) => settings.updateApp({ enrichment_opt_in: consent }),
  onSuccess: () => (open.value = false),
  meta: {
    success: (_data, consent) => (consent ? t('enrichment.consent.on') : t('settings.saved')),
    error: 'settings.saveFailed',
  },
})
function decline() {
  if (remember.value) answer.mutate(false)
  else open.value = false
}
</script>

<template>
  <Dialog overlay="enrichment-consent" v-model:open="open" :title="t('enrichmentAsk.title')" size="sheet" plain>
    <div class="grid gap-4" data-enrichment-consent>
      <p class="text-sm text-muted-foreground">{{ t('enrichmentAsk.body') }}</p>
      <Label for="enrichment-remember" class="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-b border-border text-base font-medium">
        {{ t('enrichmentAsk.remember') }}
        <Checkbox id="enrichment-remember" v-model="remember" />
      </Label>
      <div class="grid grid-cols-2 gap-2">
        <Button size="lg" :loading="answer.isPending.value" @click="answer.mutate(true)">{{ t('enrichmentAsk.accept') }}</Button>
        <Button variant="outline" size="lg" class="bg-card" @click="decline">{{ t('enrichmentAsk.decline') }}</Button>
      </div>
    </div>
  </Dialog>
</template>
