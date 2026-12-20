<!-- The area 'all': everything in one web component. The page has no actions, and the details say so. -->
<script setup lang="ts">
import { computed, toRef } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { creditCheckTextsOf } from '@shared';
import CreditCheckDetails from './CreditCheckDetails.vue';
import { useCreditCheck } from './use-credit-check.ts';

const props = defineProps<{ workflow?: BcElementProps['workflow']; language?: string; request?: BcElementProps['request'] }>();
const texts = computed(() => creditCheckTextsOf(props.language));
const workflow = toRef(props, 'workflow');
const { loaded, problem } = useCreditCheck(workflow);

// The cockpit knows the case which asked by its own id, which the module gave the page.
const openCase = (workflowId: string) => { props.request?.('workflow.navigateToWorkflow', { workflowId })?.catch(() => {}); };
</script>

<template>
  <p v-if="problem" class="problem" role="alert" :data-testid="`credit-check-problem-${problem}`">{{ texts[problem] }}</p>
  <CreditCheckDetails v-if="loaded" :loaded="loaded" :texts="texts" :language="props.language ?? 'en'" :ended-at="workflow?.endedAt" @open-case="openCase" />
  <p v-else-if="!problem" class="hint">{{ texts.loading }}</p>
</template>
