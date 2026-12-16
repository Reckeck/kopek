<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { BellRing, Settings2 } from 'lucide-vue-next'

import { bankItemRequest, useBankActions } from '@/features/bank-op-review'
import { BankRuleDialog } from '@/features/bank-rule-edit'
import { useBankInbox } from '@/entities/bank-op'
import { useStoreTree } from '@/shared/api/queries'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import BankInboxRow from './BankInboxRow.vue'

/** What the bank told and nobody reviewed yet, newest first: each row is booked through quick add or skipped. */
const { t } = useI18n()
const router = useRouter()
const { query, state, pending } = useBankInbox()
const { link, ignore } = useBankActions()
const tree = useStoreTree()
const stores = computed(() => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store])))
const storeOf = (entry: BankInboxEntry) => (entry.store_id ? stores.value.get(entry.store_id) : undefined)
/** Without the access nothing more will come: said here, where the user waits for it. */
const blocked = computed(() => Boolean(state.data.value?.supported && !state.data.value.granted))
const openSettings = () => void router.push({ name: 'settings', query: { section: 'bank-push' } })
const marked = ref<BankInboxEntry | null>(null)
const marking = ref(false)
function mark(entry: BankInboxEntry) {
  marked.value = entry
  marking.value = true
}
const book = (entry: BankInboxEntry) => openQuickAdd(bankItemRequest(entry))
</script>

<template>
  <div class="grid gap-3" data-bank-inbox>
    <div class="flex items-center justify-between gap-3">
      <p class="min-w-0 text-sm" :class="blocked ? 'text-warning' : 'text-muted-foreground'" data-bank-hint>
        {{ t(blocked ? 'bankPush.noAccess' : 'bankPush.hint') }}
      </p>
      <Button variant="outline" size="sm" class="shrink-0" data-tour="bank-inbox-settings" data-bank-settings @click="openSettings">
        <Settings2 />{{ t('bankPush.settings') }}
      </Button>
    </div>
    <SectionState
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="pending.length === 0"
      :empty-title="t('bankPush.empty.title')"
      :empty-description="t('bankPush.empty.body')"
      :empty-icon="BellRing"
      :rows="3"
      @retry="query.refetch()"
    >
      <Card flush class="divide-y divide-border overflow-hidden" data-tour="bank-inbox-list">
        <BankInboxRow
          v-for="entry in pending"
          :key="entry.item.id"
          :entry="entry"
          :account="storeOf(entry)?.name"
          :busy="link.isPending.value || ignore.isPending.value"
          @book="book(entry)"
          @link="link.mutate(entry)"
          @mark="mark(entry)"
          @ignore="ignore.mutate(entry)"
        />
      </Card>
    </SectionState>
    <BankRuleDialog v-if="marked" v-model:open="marking" :bank="{ id: marked.item.bank, name: marked.bank_name }" :text="marked.item.text" />
  </div>
</template>
