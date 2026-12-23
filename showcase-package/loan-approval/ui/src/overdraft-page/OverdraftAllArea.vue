<!-- The area 'all': everything in one web component. The page has no actions, and the details say so. -->
<script setup lang="ts">
import { computed, toRef } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { overdraftTextsOf } from '@shared';
import OverdraftDetails from './OverdraftDetails.vue';
import { useOverdraft } from './use-overdraft.ts';

const props = defineProps<{ workflow?: BcElementProps['workflow']; language?: string }>();
const texts = computed(() => overdraftTextsOf(props.language));
const workflow = toRef(props, 'workflow');
const { loaded, problem } = useOverdraft(workflow);
</script>

<template>
  <p v-if="problem" class="problem" role="alert" :data-testid="`overdraft-problem-${problem}`">{{ texts[problem] }}</p>
  <OverdraftDetails v-if="loaded" :loaded="loaded" :texts="texts" :language="props.language ?? 'en'" :ended-at="workflow?.endedAt" />
  <p v-else-if="!problem" class="hint">{{ texts.loading }}</p>
</template>
