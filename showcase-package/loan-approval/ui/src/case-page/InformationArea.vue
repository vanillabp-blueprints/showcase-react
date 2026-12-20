<!-- The area 'information': the data of the loan request. -->
<script setup lang="ts">
import { computed, toRef } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { caseTextsOf } from '@shared';
import CaseDetails from './CaseDetails.vue';
import { useCase } from './use-case.ts';

const props = defineProps<{ workflow?: BcElementProps['workflow']; language?: string }>();
const texts = computed(() => caseTextsOf(props.language));
const workflow = toRef(props, 'workflow');
const { loaded, problem } = useCase(workflow);
</script>

<template>
  <p v-if="problem" class="problem" role="alert" :data-testid="`case-problem-${problem}`">{{ texts[problem] }}</p>
  <CaseDetails v-if="loaded" :loaded="loaded" :texts="texts" :language="props.language ?? 'en'" :ended-at="workflow?.endedAt" />
  <p v-else-if="!problem" class="hint">{{ texts.loading }}</p>
</template>
