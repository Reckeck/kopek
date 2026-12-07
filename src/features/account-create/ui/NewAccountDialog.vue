<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { isRentedProperty } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { Dialog } from '@/shared/ui/dialog'

import { NEW_ACCOUNT_KINDS, type NewAccountKind, type NewAccountKindInfo } from '../lib/account-kinds'
import { useAccountCreate } from '../model/use-account-create'
import NewAccountForm from './NewAccountForm.vue'
import NewAccountKinds from './NewAccountKinds.vue'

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

function openPage(store: Store, query: Record<string, string> = {}) {
  open.value = false
  void router.push({ name: 'wallet', params: { id: store.id }, query })
}
const create = useAccountCreate((store, rentMissing) => {
  // Every property opens its page at once (owner 07.12: no «что дальше» step — a new home's page starts with the
  // utilities' empty state). A rented home whose rent could not be saved opens with the rent dialog.
  const rentLost = rentMissing && store.kind === 'property' && isRentedProperty(store.property)
  openPage(store, rentLost ? { item: 'new', kind: 'housing' } : {})
})
function pick(info: NewAccountKindInfo) {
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
    <NewAccountForm v-if="picked" :info="picked" :pending="create.isPending.value" @submit="create.mutate($event)" />
    <NewAccountKinds v-else :cash-name="cash?.name ?? null" :kinds="props.kinds" @pick="pick" />
  </Dialog>
</template>
