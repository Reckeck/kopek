<script setup lang="ts">
import AppLevelCard from './AppLevelCard.vue'
import ModulesCard from './ModulesCard.vue'

/** «Уровень и модули» (spec app-levels D3, D5): how much the app shows, and which modules are on. */
</script>

<template>
  <div class="grid gap-4" data-settings-levels-modules>
    <AppLevelCard />
    <ModulesCard />
  </div>
</template>
