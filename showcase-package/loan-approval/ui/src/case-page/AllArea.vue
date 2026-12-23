<!-- The area 'all': everything in one web component, so no messages are needed. -->
<script setup lang="ts">
import { computed, toRef } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { caseTextsOf } from '@shared';
import CaseActions from './CaseActions.vue';
import CaseDetails from './CaseDetails.vue';
import ChangesView from './ChangesView.vue';
import OpenTasks from './OpenTasks.vue';
import ProcessView from './ProcessView.vue';
import { useCase } from './use-case.ts';

const props = defineProps<{ workflow?: BcElementProps['workflow']; language?: string; showNotification: BcElementProps['showNotification'] }>();
const texts = computed(() => caseTextsOf(props.language));
const { loaded, problem, reload, changes } = useCase(toRef(props, 'workflow'));
const workflow = toRef(props, 'workflow');
</script>

<template>
  <p v-if="problem" class="problem" role="alert" :data-testid="`case-problem-${problem}`">{{ texts[problem] }}</p>
  <template v-if="loaded">
    <CaseDetails :loaded="loaded" :texts="texts" :language="props.language ?? 'en'" :ended-at="workflow?.endedAt" />
    <OpenTasks :workflow="workflow" :texts="texts" :language="props.language ?? 'en'" :changes="changes" />
    <ProcessView :workflow="workflow" :texts="texts" :language="props.language ?? 'en'" :changes="changes" />
    <ChangesView :workflow="workflow" :texts="texts" :language="props.language ?? 'en'" :changes="changes" />
    <CaseActions :loaded="loaded" :texts="texts" :language="props.language" :show-notification="props.showNotification" @changed="reload" @refused="reload" />
  </template>
  <p v-else-if="!problem" class="hint">{{ texts.loading }}</p>
</template>
