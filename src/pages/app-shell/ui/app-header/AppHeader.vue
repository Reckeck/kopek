<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, WifiOff } from 'lucide-vue-next'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { PageContainer } from '@/shared/ui/page-container'
import { useIsPhone } from '@/shared/lib/phone'

import { goBackOrToRoot } from '../../lib/header-back'
import { showBack as showsBack } from '../../lib/show-back'
import { ProfileMenu } from '../profile-menu'

/**
 * The top bar: on a phone Back (off a section root), the title, search and the profile icon; on a
 * desktop the title, the search field with the `Ctrl K` hint and the profile button. Settings, rules,
 * automations, sync, tools and the vault's actions live in the profile menu; only the offline state stays
 * here, as a small badge.
 */
const props = defineProps<{
  title: string
  online: boolean
  /** Something above (the sandbox bar) already clears the status bar. */
  covered?: boolean
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()

const showBack = computed(() => showsBack(phone.value, route.name))

const goBack = () => goBackOrToRoot(router, route)
</script>

<template>
  <!-- The page's box (PageContainer): its sides and width match the page; the hidden overflow keeps the scrollbar's
       gutter as the page's scroller does, so the right edges meet. A phone keeps 8 px on the right for the 44 px buttons. -->
  <PageContainer
    as="header"
    class="relative box-content shrink-0 overflow-hidden scrollbar-stable max-md:pr-2"
    :class="!props.covered && 'pt-safe'"
    body-class="flex h-14 items-center gap-4 max-md:gap-1 md:h-18"
  >
    <!-- The sidebar folds from its own logo (AppSidebar); a phone has no sidebar. -->
    <Button v-if="showBack" variant="ghost" size="icon" class="shrink-0" :aria-label="t('actions.back')" data-header-back @click="goBack">
      <ArrowLeft class="size-5" />
    </Button>
    <h1 class="heading-page min-w-0 flex-1 truncate">{{ props.title }}</h1>

    <Badge v-if="!props.online" variant="destructive" class="gap-1">
      <WifiOff class="size-3" />
      {{ t('app.offline') }}
    </Badge>

    <slot name="search" />
    <ProfileMenu />
  </PageContainer>
</template>
