<script setup lang="ts">
import { computed } from "vue";
import { DINING_HOURS_URL, SWIPE_LABELS, type SwipePolicy, diningHallNamed } from "../dining-halls.ts";

const props = defineProps<{ venue?: string | null; swipes?: SwipePolicy | string | null }>();

const hall = computed(() => diningHallNamed(props.venue));
const swipe = computed(() => (props.swipes === "HOST_SWIPES" || props.swipes === "BRING_OWN" ? SWIPE_LABELS[props.swipes] : null));
</script>

<template>
  <div v-if="hall || swipe" class="dining-info">
    <div v-if="swipe" class="row dining-swipe">
      <span class="badge badge-swipe">{{ swipe.short }}</span>
      <span class="small">{{ swipe.long }}</span>
    </div>
    <div v-if="hall" class="small muted">
      {{ hall.name }} dining hall, {{ hall.address }} ·
      <a :href="DINING_HOURS_URL" target="_blank" rel="noopener">Hours</a> ·
      <a :href="hall.menuUrl" target="_blank" rel="noopener">Menu</a>
    </div>
  </div>
</template>
