<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ status: string }>();

// the host's side of the commitment, in order. a step fills in with ink once the host has done it
const STEPS = ["OPEN", "CONFIRMED", "BOOKED"];
const reached = computed(() => STEPS.indexOf(props.status));
</script>

<template>
  <div v-if="reached >= 0" class="host-steps">
    <ol>
      <li v-for="(step, i) in STEPS" :key="step" :class="{ done: i <= reached }" :aria-current="i === reached ? 'step' : undefined">
        {{ step }}
      </li>
    </ol>
    <p v-if="$slots.default" class="small muted"><slot /></p>
  </div>
</template>
