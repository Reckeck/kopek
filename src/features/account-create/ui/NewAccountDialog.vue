<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useStoreTree } from '@/shared/api/queries'
import { Dialog } from '@/shared/ui/dialog'

import { NEW_ACCOUNT_KINDS, type NewAccountKind, type NewAccountKindInfo } from '../lib/account-kinds'
import { NewDepositForm } from '@/features/subaccount-create/@x/account-create'

import { useAccountCreate } from '../model/use-account-create'
import NewAccountForm from './NewAccountForm.vue'
import NewAccountKinds from './NewAccountKinds.vue'
import NewLoanForm from './NewLoanForm.vue'
import NewLoyaltyForm from './NewLoyaltyForm.vue'

/**
 * «Новый счёт» (boards 388581 → 388875 phone, 1024267 → 1024607 desktop): one question «Что это?» instead of a
 * wizard, then the short form of that kind; a created account opens its page. The vault's one cash account is
 * opened instead of making a second one (the core keeps exactly one). `kinds` narrows «Что это?» to the kinds of the
 * place it was opened from (a class of «Капитал»); a single kind skips the question.
 */
const props = defineProps<{ kinds?: readonly NewAccountKind[] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const router = useRouter()
const tree = useStoreTree(open)

const picked = ref<NewAccountKindInfo | null>(null)
watch(open, (now) => {
  if (!now) return
  // A class's «+» passes one kind: the form opens on it at once.
  const only = props.kinds?.length === 1 ? NEW_ACCOUNT_KINDS.find((info) => info.id === props.kinds?.[0]) : undefined
  picked.value = only?.kind ? only : null
})
const cash = computed(() => (tree.data.value ?? []).find((node) => node.store.kind === 'cash' && !node.store.archived)?.store ?? null)
const title = computed(() => (picked.value ? t(`newAccount.kinds.${picked.value.id}.form`) : t('newAccount.title')))

function openPage(store: Store) {
  open.value = false
  // A new exchange asks for its read-only key at once: its page opens the key dialog on `connect=1`.
  void router.push({ name: 'wallet', params: { id: store.id }, query: store.kind === 'exchange' ? { connect: '1' } : {} })
}
// Every account opens its page at once (owner 07.12: no «что дальше» step — a new home's page starts with the
// utilities' empty state; a rented home is created together with its rent).
const create = useAccountCreate((store) => openPage(store))
function pick(info: NewAccountKindInfo) {
  if (info.to) {
    open.value = false
    void router.push(info.to)
    return
  }
  if (info.id === 'cash' && cash.value) {
    open.value = false
    void router.push({ name: 'wallet', params: { id: cash.value.id } })
    return
  }
  picked.value = info
}
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="new-account" :title="title">
    <!-- A deposit is a sub-account under a bank with its terms: a form of its own (owner 07.12). -->
    <NewDepositForm v-if="picked?.id === 'deposit'" @created="openPage" />
    <!-- A bonus programme is created as a programme, a loan with its debt and terms (accounts-rework W6). -->
    <NewLoyaltyForm v-else-if="picked?.id === 'loyalty'" @created="openPage" />
    <NewLoanForm v-else-if="picked?.id === 'loan'" :pending="create.isPending.value" @submit="create.mutate($event)" />
    <NewAccountForm v-else-if="picked" :info="picked" :pending="create.isPending.value" @submit="create.mutate($event)" />
    <NewAccountKinds v-else :cash-name="cash?.name ?? null" :kinds="props.kinds" @pick="pick" />
  </Dialog>
</template>
