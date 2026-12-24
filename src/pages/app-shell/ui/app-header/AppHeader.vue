<script setup lang="ts">
import { computed } from 'vue'
import { type RouteLocationRaw, RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, ChevronRight, WifiOff } from 'lucide-vue-next'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { PageContainer } from '@/shared/ui/page-container'
import { HEADER_ACTIONS_ID } from '@/shared/lib/header-actions'
import { useIsPhone } from '@/shared/lib/phone'

import { TEXT_LINK } from '@/shared/ui/interactive'
import { goBackOrToRoot } from '../../lib/header-back'
import { sectionOfPage } from '../../lib/nav-sections'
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
  /** The way back to the title on a desktop, section root first («Бюджет › План ›»). */
  crumbs?: { label: string; to: RouteLocationRaw }[]
  online: boolean
  /** Something above (the sandbox bar) already clears the status bar. */
  covered?: boolean
  /** The page under it is scrolled: a hairline at the bar's bottom edge instead of a hard cut (owner, 27.11; Q32). */
  scrolled?: boolean
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()

const showBack = computed(() => showsBack(phone.value, route.name))
/** A phone has Back for this; a desktop gets the trail (owner, 27.11). */
const trail = computed(() => (phone.value ? [] : (props.crumbs ?? [])))

/** A phone's page of a section sits under the section's tab row, which names it: the bar names the section («Бюджет»). */
const title = computed(() => {
  const section = phone.value ? sectionOfPage(route.name) : undefined
  return section ? t(section.key) : props.title
})

const goBack = () => goBackOrToRoot(router, route)
/** Drawn over the bar's own box, so showing it moves nothing (rule 17). */
const HAIRLINE_CLASS =
  'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border after:opacity-0 after:transition-opacity'
</script>

<template>
  <!-- The page's box (PageContainer): its sides and width match the page; the hidden overflow keeps the scrollbar's
       gutter as the page's scroller does, so the right edges meet. A phone keeps 8 px on the right for the 44 px buttons. -->
  <PageContainer
    as="header"
    class="relative box-content shrink-0 overflow-hidden scrollbar-stable max-md:pr-2"
    :class="[!props.covered && 'pt-safe', HAIRLINE_CLASS, props.scrolled && 'after:opacity-100']"
    :data-scrolled="props.scrolled || undefined"
    body-class="flex h-14 items-center gap-4 max-md:gap-1 md:h-18"
  >
    <!-- The sidebar folds from its own logo (AppSidebar); a phone has no sidebar. -->
    <Button v-if="showBack" variant="ghost" size="icon" class="shrink-0" :aria-label="t('actions.back')" data-header-back @click="goBack">
      <ArrowLeft class="size-5" />
    </Button>
    <div class="flex min-w-0 flex-1 items-center gap-1.5">
      <nav v-if="trail.length" class="flex min-w-0 shrink items-center gap-1.5" :aria-label="t('nav.breadcrumbs')" data-header-crumbs>
        <template v-for="crumb in trail" :key="crumb.label">
          <RouterLink
            :to="crumb.to"
            class="heading-page truncate text-muted-foreground"
            :class="TEXT_LINK"
            data-header-crumb
          >
            {{ crumb.label }}
          </RouterLink>
          <ChevronRight class="size-5 shrink-0 text-tertiary" aria-hidden="true" />
        </template>
      </nav>
      <h1 class="heading-page min-w-0 truncate">{{ title }}</h1>
    </div>

    <Badge v-if="!props.online" variant="destructive" class="gap-1">
      <WifiOff class="size-3" />
      {{ t('app.offline') }}
    </Badge>

    <div :id="HEADER_ACTIONS_ID" class="flex shrink-0 items-center empty:hidden" data-header-actions />
    <slot name="search" />
    <ProfileMenu />
  </PageContainer>
</template>
