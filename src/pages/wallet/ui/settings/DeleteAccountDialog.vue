<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Trash2 } from 'lucide-vue-next'

import { noticeRoute, reachable } from '@/shared/lib/notice-link'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SectionState } from '@/shared/ui/section-state'

import { groupStoreLinks } from '../../lib/store-links'
import { useOperationTitles, useStoreLinks } from '../../model/use-store-links'
import StoreLinkRow from './StoreLinkRow.vue'

/**
 * «Удалить» of the danger zone, in three states: the list is on its way (nothing is claimed, no delete), it failed
 * («Повторить»), or it is here. With nothing left that names the account it is the usual question; otherwise the
 * records that still hold it, grouped by kind, each by its name, a tap opens it; those are not removed for the user.
 * A property's own rent and utility items (`goes_with`) never hold it: they are listed apart as going with it, and the
 * payments made for them stay ordinary operations. An archived account is not offered «В архив» again.
 */
const props = defineProps<{ store: Store; deleting: boolean; archiving: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: []; archive: [] }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const links = useStoreLinks(
  () => props.store.id,
  () => open.value,
)
const settled = computed(() => !links.isFetching.value && links.isSuccess.value)
const failed = computed(() => (links.isFetching.value ? undefined : (links.error.value ?? undefined)))
const list = computed(() => links.data.value ?? [])
const blocking = computed(() => list.value.filter((link) => !link.goes_with))
const going = computed(() => list.value.filter((link) => link.goes_with))
const held = computed(() => settled.value && blocking.value.length > 0)
const groups = computed(() => groupStoreLinks(blocking.value))
const operations = useOperationTitles(list, () => open.value)
const primary = computed(() => settled.value && (!held.value || !props.store.archived))
const ownNote = computed(() => {
  if (going.value.length) return 'accountSettings.links.ownPropertyItems'
  return props.store.kind === 'property' ? 'accountSettings.links.ownProperty' : 'accountSettings.links.own'
})

const title = computed(() => {
  if (held.value) return t('accountSettings.links.title', { name: props.store.name })
  return settled.value ? t('accountSettings.delete.title', { name: props.store.name }) : t('accountSettings.delete.row')
})
const description = computed(() => {
  if (held.value) return t('accountSettings.links.body')
  return settled.value ? t('accountSettings.delete.body') : undefined
})

function rowTitle(link: StoreLink): string {
  if (link.kind === 'other') return t('accountSettings.links.kind.other')
  if (link.kind === 'operation') return operations.value.get(link.id)?.title ?? t('accountSettings.links.operation')
  return link.title || t(`accountSettings.links.kind.${link.kind}`)
}

function rowNote(link: StoreLink): string | undefined {
  if (link.kind === 'operation') return operations.value.get(link.id)?.day
  if (link.kind === 'other' || link.kind === 'pending_import') return t('accountSettings.links.records', { count: link.count })
  return undefined
}

/** A card opens over the screen the dialog sits on, so the dialog goes first. */
async function openLink(link: StoreLink) {
  const target = noticeRoute(link.link, route.query)
  if (!target) return
  open.value = false
  await nextTick()
  void router.push(reachable(router, target))
}
</script>

<template>
  <Dialog v-model:open="open" overlay="account-delete" size="sm" :title="title" :description="description">
    <SectionState :loading="!settled && !failed" :error="failed" skeleton="list" :rows="3" @retry="links.refetch()">
      <div v-if="held" class="grid gap-4" data-store-links>
        <section v-for="group in groups" :key="group.kind" :data-links-kind="group.kind" class="grid">
          <h3 class="pb-1 text-sm font-medium text-muted-foreground">
            {{ t(`accountSettings.links.kind.${group.kind}`) }} · {{ group.rows.length }}
          </h3>
          <div class="divide-y divide-border">
            <StoreLinkRow
              v-for="link in group.rows"
              :key="`${link.kind}:${link.id}`"
              :link="link"
              :title="rowTitle(link)"
              :note="rowNote(link)"
              :operation="operations.get(link.id)"
              @open="openLink(link)"
            />
          </div>
        </section>
      </div>
      <section v-if="settled && going.length" :class="['grid', held ? 'mt-4' : '']" data-store-links-going>
        <h3 class="pb-1 text-sm font-medium text-muted-foreground">
          {{ t('accountSettings.links.goingWith') }} · {{ going.length }}
        </h3>
        <div class="divide-y divide-border">
          <StoreLinkRow
            v-for="link in going"
            :key="`${link.kind}:${link.id}`"
            :link="link"
            :title="rowTitle(link)"
            @open="openLink(link)"
          />
        </div>
      </section>
      <p v-if="settled" class="mt-3 text-sm text-muted-foreground" data-store-links-own>{{ t(ownNote) }}</p>
    </SectionState>
    <template #footer>
      <Button
        v-if="primary"
        :variant="held ? 'default' : 'destructive'"
        :loading="held ? props.archiving : props.deleting"
        :disabled="held ? props.archiving : props.deleting"
        :data-confirm-action="held ? undefined : ''"
        :data-links-archive="held ? '' : undefined"
        @click="held ? emit('archive') : emit('confirm')"
      >
        <Trash2 v-if="!held" />
        {{ held ? t('accountSettings.archive.row') : t('accountSettings.delete.row') }}
      </Button>
      <Button variant="outline" @click="open = false">{{ held || !settled ? t('actions.close') : t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
