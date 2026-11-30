<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ status: string }>();

// the host's side of the commitment, in order. the line fills in with ink up to the step the host has reached
const STEPS = [
  { status: "OPEN", label: "Open" },
  { status: "CONFIRMED", label: "Confirmed" },
  { status: "BOOKED", label: "Booked" },
];
const reached = computed(() => STEPS.findIndex((step) => step.status === props.status));
</script>

<template>
  <div v-if="reached >= 0" class="host-steps">
    <ol>
      <li v-for="(step, i) in STEPS" :key="step.status" :class="{ done: i <= reached }" :aria-current="i === reached ? 'step' : undefined">
        {{ step.label }}
      </li>
    </ol>
    <p v-if="$slots.default" class="small muted"><slot /></p>
  </div>
</template>
