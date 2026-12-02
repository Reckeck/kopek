<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Link2, ListPlus, MoreHorizontal } from 'lucide-vue-next'

import type { QuickExpectedState } from '@/features/transaction-create'
import { hotkeyLabel } from '@/shared/lib/hotkeys'
import { useIsPhone } from '@/shared/lib/phone'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { Kbd } from '@/shared/ui/kbd'

/**
 * The foot of a new operation (board 533529): on a desktop one short line «Enter сохранить», then «⋯» with «Сохранить и
 * ещё» (Ctrl Enter) and «Сохранить и связать» (Ctrl Alt Enter, owner Q78) — their keys on the right of the items, the
 * touch way to the same (rule 16) — and the save button of the kind. A phone shows no keys. Money not here yet (v3.4,
 * boards «Quick add — transfer planned / in transit», «income in transit») says what the save does: «Запланировать»,
 * «Отправил», «Ждать»; an awaited refund books the purchase, so it keeps the kind's word.
 */
/** `chain`: «Сохранить и связать» (advanced). */
const props = defineProps<{ kind: string; expected?: QuickExpectedState | null; saving: boolean; failed: boolean; chain: boolean }>()
const emit = defineEmits<{ next: []; link: [] }>()
const { t } = useI18n()
const phone = useIsPhone()
/** The key caps of board 533529: outlined, monospaced (as the top bar's «Ctrl K»). */
const KBD = 'h-5.5 rounded-[6px] border border-border-strong bg-card px-1.5 font-mono font-normal'
/** A phone has no keys to show. */
const keys = (id: 'saveAndNext' | 'saveAndLink') => (phone.value ? undefined : hotkeyLabel(id))
const label = computed(() => {
  if (props.failed) return t('quickAdd.saveAgain')
  if (props.expected && props.expected !== 'refund') return t(`quickExpected.submit.${props.expected}.${props.kind}`)
  return t(`quickAdd.save.${props.kind}`)
})
const actions = computed<UiAction[]>(() => {
  const next: UiAction = { id: 'next', label: t('quickAdd.saveNext'), icon: ListPlus, shortcut: keys('saveAndNext'), run: () => emit('next') }
  const link: UiAction = {
    id: 'link',
    label: t('quickAdd.saveLink'),
    hint: t('quickAdd.saveLinkHint'),
    icon: Link2,
    shortcut: keys('saveAndLink'),
    run: () => emit('link'),
  }
  return props.chain ? [next, link] : [next]
})
</script>

<template>
  <div class="flex w-full min-w-0 items-center gap-2">
    <p v-if="!phone" class="mr-auto flex min-w-0 items-center gap-x-1.5 truncate text-xs whitespace-nowrap text-muted-foreground" data-quick-add-keys>
      <Kbd :class="KBD">Enter</Kbd>{{ t('quickAdd.keySave') }}
    </p>
    <ActionMenu :actions="actions" :label="t('quickAdd.saveMenu')" :sheet="{ title: t('quickAdd.saveMenu') }">
      <template #trigger="{ open }">
        <Button type="button" variant="outline" size="icon-action" class="shrink-0" :aria-label="t('quickAdd.saveMenu')" data-quick-save-menu @click="open">
          <MoreHorizontal class="size-5" />
        </Button>
      </template>
    </ActionMenu>
    <Button
      form="quick-add-form"
      type="submit"
      size="action"
      data-quick-add-submit
      :class="phone && 'flex-1'"
      :loading="props.saving"
    >
      {{ label }}
    </Button>
  </div>
</template>
