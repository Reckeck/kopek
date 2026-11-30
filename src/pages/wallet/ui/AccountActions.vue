<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, useRouter } from 'vue-router'
import { ArrowLeftRight, Check, Download, FileText, MoreHorizontal, Plus } from 'lucide-vue-next'

import { useSaveBankStatement } from '@/features/tax-settings-edit'
import { ReconcileDialog } from '@/features/transaction-create'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'

/**
 * The account's chips (board 386151, Chips): «Перевести» opens Quick add on a transfer from it,
 * «Сверить» the reconcile sheet (board 1025156), then the rest — «Новый субсчёт» (`addSub`) only when no
 * «Субсчета» card is on the page with its own «Новый ›» (`canAddSub`); the operations card has «Все ›», so no
 * «Все операции счёта» here (owner, 29.11: the same action twice). The settings sit on the page itself (Q68), so no
 * «Настройки счёта». The rest folds into «Ещё» only from two actions on; one is a chip of its own (a one-row menu is a
 * detour). The balance history (board 442549) has «Выписка» (`statement`) in place of the rest. A business account
 * adds «Выписка для 1С» (board «Account — business»).
 */
const props = defineProps<{
  storeId: string
  name: string
  currency: string
  statement?: RouteLocationRaw
  canAddSub?: boolean
  /** Q61: only a group of its sub-accounts — nothing of its own to reconcile, so no «Сверить». */
  groupOnly?: boolean
  /** A business account (ADR 07): «Выписка для 1С» of this year (T124). */
  business?: boolean
}>()
const emit = defineEmits<{ addSub: [] }>()
const reconciling = ref(false)
const { t } = useI18n()
const router = useRouter()
const statement1c = useSaveBankStatement()

const more = computed<UiAction[]>(() =>
  [{ id: 'sub-account', icon: Plus, label: t('subAccount.newLong'), hidden: !props.canAddSub, run: () => emit('addSub') }].filter(
    (action) => !action.hidden,
  ),
)
/** «Ещё» only for two actions or more; fewer are chips of their own. */
const folded = computed(() => more.value.length > 1)

const CHIP = 'h-9 gap-1.5 rounded-full px-3 [&_svg]:text-muted-foreground'
</script>

<template>
  <div class="flex flex-wrap gap-2" data-account-actions data-tour="account-actions">
    <!-- A group-only parent holds no money of its own: nothing to transfer from it (owner, 29.11). -->
    <Button
      v-if="!props.groupOnly"
      variant="outline"
      :class="[CHIP, 'bg-card']"
      @click="openQuickAdd({ kind: 'transfer', storeId: props.storeId })"
    >
      <ArrowLeftRight class="size-5" />
      {{ t(props.business ? 'businessAccount.withdraw' : 'accountScreen.actions.transfer') }}
    </Button>
    <Button v-if="!props.groupOnly" variant="outline" :class="[CHIP, 'bg-card']" data-account-reconcile @click="reconciling = true">
      <Check class="size-5" />
      {{ t('accountScreen.actions.reconcile') }}
    </Button>
    <Button
      v-if="props.statement"
      variant="outline"
      :class="[CHIP, 'bg-card']"
      data-account-statement
      @click="router.push(props.statement)"
    >
      <FileText class="size-5" />
      {{ t('accountScreen.actions.statement') }}
    </Button>
    <Button
      v-if="props.business && !props.statement"
      variant="outline"
      :class="[CHIP, 'bg-card']"
      :loading="statement1c.isPending.value"
      data-account-1c
      @click="statement1c.mutate(new Date().getFullYear())"
    >
      <Download class="size-5" />
      {{ t('businessAccount.statement') }}
    </Button>
    <template v-if="!props.statement">
      <ActionMenu v-if="folded" :actions="more" :label="t('accountScreen.actions.more')" :sheet="{ title: props.name }">
        <template #trigger="{ open }">
          <Button variant="outline" @click="open" :class="[CHIP, 'border-dashed border-strong bg-transparent text-muted-foreground']">
            <MoreHorizontal class="size-5" />
            {{ t('accountScreen.actions.more') }}
          </Button>
        </template>
      </ActionMenu>
      <template v-else>
        <Button
          v-for="action in more"
          :key="action.id"
          variant="outline"
          :class="[CHIP, 'bg-card']"
          :data-account-action="action.id"
          @click="action.run?.()"
        >
          <component :is="action.icon" class="size-5" />
          {{ action.label }}
        </Button>
      </template>
    </template>
    <ReconcileDialog v-if="!props.groupOnly" v-model:open="reconciling" :store-id="props.storeId" :currency="props.currency" />
  </div>
</template>
