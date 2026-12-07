<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { isHomeProperty, isRentedProperty } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { Dialog } from '@/shared/ui/dialog'

import { NEW_ACCOUNT_KINDS, type NewAccountKind, type NewAccountKindInfo } from '../lib/account-kinds'
import { useAccountCreate } from '../model/use-account-create'
import NewAccountForm from './NewAccountForm.vue'
import NewAccountKinds from './NewAccountKinds.vue'
import NewPropertyNext from './NewPropertyNext.vue'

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
/** A new home waits for «Добавить коммунальные» or «Позже» (Q74) before its page opens. */
const home = ref<Store | null>(null)
/** The home's page is opened once; the step stays on screen while the sheet slides away. */
let homeLeft = false
watch(open, (now) => {
  // Closing the next step still opens the new home's page.
  if (!now) return leaveHome()
  const only = props.kinds?.length === 1 ? NEW_ACCOUNT_KINDS.find((info) => info.id === props.kinds?.[0]) : undefined
  picked.value = only?.kind ? only : null
  home.value = null
  homeLeft = false
})
const cash = computed(() => (tree.data.value ?? []).find((node) => node.store.kind === 'cash' && !node.store.archived)?.store ?? null)
const title = computed(() => {
  if (home.value) return t('propertyNext.head')
  return picked.value ? t(`newAccount.kinds.${picked.value.id}.form`) : t('newAccount.title')
})

function openPage(store: Store, query: Record<string, string> = {}) {
  open.value = false
  void router.push({ name: 'wallet', params: { id: store.id }, query })
}
/** The new home's page, with the first utilities item's sheet open when asked (`?item=new`). */
function leaveHome(query: Record<string, string> = {}) {
  if (!home.value || homeLeft) return
  homeLeft = true
  openPage(home.value, query)
}
const create = useAccountCreate((store, rentMissing) => {
  // A rented home was asked everything in its form (owner 07.12): its page opens at once — with the rent dialog if the
  // rent could not be saved. An owned home is still offered its utilities first (Q74).
  if (store.kind === 'property' && isRentedProperty(store.property)) openPage(store, rentMissing ? { item: 'new', kind: 'housing' } : {})
  else if (store.kind === 'property' && isHomeProperty(store.property)) home.value = store
  else openPage(store)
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
    <NewPropertyNext v-if="home" :name="home.name" @utilities="leaveHome({ item: 'new' })" @later="leaveHome()" />
    <NewAccountForm v-else-if="picked" :info="picked" :pending="create.isPending.value" @submit="create.mutate($event)" />
    <NewAccountKinds v-else :cash-name="cash?.name ?? null" :kinds="props.kinds" @pick="pick" />
  </Dialog>
</template>
