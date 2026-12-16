<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ClipboardPaste, Trash2 } from 'lucide-vue-next'

import { BankRuleDialog, BankRuleTemplate, useBankRuleActions } from '@/features/bank-rule-edit'
import { BankItemText, useBankInbox } from '@/entities/bank-op'
import { formatAsOf } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ConfirmButton } from '@/shared/ui/confirm-button'
import { Dialog } from '@/shared/ui/dialog'

/**
 * One app Kopek reads: the notifications it sent that nothing reads yet, each ready to be marked, and the user's rules.
 * A rule is deleted at once and comes back with the undo.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ bank: BankPushBank }>()
const { t } = useI18n()
const { pending } = useBankInbox()
const { removeApp, deleteRule } = useBankRuleActions()

/** Enough to see what the app sends; the rest is in the inbox. */
const SHOWN = 10
const samples = computed(() =>
  pending.value
    .filter((entry) => entry.item.bank === props.bank.id && entry.item.text && !entry.item.operation)
    .slice(0, SHOWN),
)
const marking = ref(false)
const sample = ref<BankText | null>(null)
function mark(text: BankText | null) {
  sample.value = text
  marking.value = true
}
const kindOf = (rule: BankRule) => t(rule.kind === 'ignore' ? 'bankRule.kind.ignore' : `bankPush.kind.${rule.kind}`)
const remove = () => removeApp.mutate(props.bank.id, { onSuccess: () => (open.value = false) })
</script>

<template>
  <Dialog v-model:open="open" overlay="bank-app" plain :title="props.bank.name" :description="t('bankRule.app.body')">
    <div class="grid gap-6" :data-bank-app-window="props.bank.id">
      <section class="grid gap-2">
        <h3 class="text-base font-medium">{{ t('bankRule.samples.title') }}</h3>
        <p v-if="samples.length === 0" class="text-sm text-muted-foreground" data-bank-samples-empty>{{ t('bankRule.samples.empty') }}</p>
        <ul v-else class="divide-y divide-border">
          <li v-for="entry in samples" :key="entry.item.id" class="flex items-center justify-between gap-3 py-3" :data-bank-sample="entry.item.id">
            <span class="grid min-w-0 gap-0.5">
              <span class="truncate text-base font-medium">{{ entry.item.text?.title || props.bank.name }}</span>
              <BankItemText v-if="entry.item.text" :text="entry.item.text" />
              <span class="text-sm text-muted-foreground">{{ formatAsOf(entry.item.posted_at) }}</span>
            </span>
            <Button size="sm" class="shrink-0" data-bank-sample-mark @click="mark(entry.item.text)">{{ t('bankRule.mark') }}</Button>
          </li>
        </ul>
        <Button variant="outline" size="sm" class="justify-self-start" data-bank-paste @click="mark(null)">
          <ClipboardPaste />{{ t('bankRule.paste.open') }}
        </Button>
      </section>
      <section v-if="props.bank.rules.length > 0" class="grid gap-2">
        <h3 class="text-base font-medium">{{ t('bankRule.rules.title') }}</h3>
        <ul class="divide-y divide-border">
          <li v-for="rule in props.bank.rules" :key="rule.id" class="flex items-center justify-between gap-3 py-3" :data-bank-rule="rule.id">
            <span class="grid min-w-0 gap-0.5">
              <span class="text-base font-medium">{{ kindOf(rule) }}</span>
              <BankRuleTemplate :rule="rule" />
            </span>
            <Button
              variant="ghost"
              size="icon"
              class="shrink-0 text-muted-foreground"
              :aria-label="t('bankRule.rules.delete')"
              :disabled="deleteRule.isPending.value"
              data-bank-rule-delete
              @click="deleteRule.mutate({ bank: props.bank.id, rule })"
            >
              <Trash2 />
            </Button>
          </li>
        </ul>
      </section>
      <ConfirmButton
        v-if="props.bank.own"
        show-label
        class="justify-self-start"
        :label="t('bankRule.app.remove')"
        :confirm-label="t('bankRule.app.removeTitle', { app: props.bank.name })"
        :description="t('bankRule.app.removeBody')"
        :disabled="removeApp.isPending.value"
        data-bank-app-remove
        @confirm="remove"
      />
    </div>
    <BankRuleDialog v-model:open="marking" :bank="props.bank" :text="sample" />
  </Dialog>
</template>
