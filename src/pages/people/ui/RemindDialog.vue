<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Share } from 'lucide-vue-next'

import { copyText } from '@/shared/lib/clipboard'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { remindText } from '../lib/remind-text'
import type { ContactDebt } from '../model/use-contact-debt'

/**
 * «Напомнить» (boards 849823, 1011412): the text the person gets, built from the debt, sent through the system
 * «Поделиться» (no server) or copied. The board's «Напомнить Олегу» declines the name: the title is «Напоминание · Олег».
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()

const name = computed(() => props.debt.contact.value?.name ?? '')
const text = computed(() => remindText(name.value, Math.abs(props.debt.net.value), props.debt.currency.value, props.debt.parts.value, t))
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

async function share() {
  if (!canShare) {
    await copyText(text.value)
    return
  }
  try {
    await navigator.share({ text: text.value })
  } catch {
    // The user closed the system sheet: nothing to say.
  }
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('peopleScreen.remindDialog.title', { name })" size="sheet" overlay="people-remind">
    <p class="rounded-xl bg-muted p-4 text-base whitespace-pre-line" data-remind-text>{{ text }}</p>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-2">
        <Button class="h-11 text-base" data-remind-share @click="share"><Share class="size-5" />{{ t('peopleScreen.remindDialog.share') }}</Button>
        <Button variant="outline" class="h-11 text-base" data-remind-copy @click="copyText(text)">
          <Copy class="size-5" />{{ t('peopleScreen.remindDialog.copy') }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>
