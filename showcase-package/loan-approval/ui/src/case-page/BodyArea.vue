<!-- The area 'body': the open tasks of the case, its process and its changes. -->
<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { caseTextsOf } from '@shared';
import ChangesView from './ChangesView.vue';
import OpenTasks from './OpenTasks.vue';
import ProcessView from './ProcessView.vue';

const props = defineProps<{ workflow?: BcElementProps['workflow']; language?: string }>();
const texts = computed(() => caseTextsOf(props.language));
const workflow = toRef(props, 'workflow');
// The area 'actions' tells this area when the case changed by an action of the user.
const changes = ref(0);
watch(() => workflow.value?.id, (_, __, onCleanup) => {
  const subscription = workflow.value?.receiveMessage(() => { changes.value += 1; });
  onCleanup(() => subscription?.unsubscribe());
}, { immediate: true });
</script>

<template>
  <OpenTasks :workflow="workflow" :texts="texts" :language="props.language ?? 'en'" :changes="changes" />
  <ProcessView :workflow="workflow" :texts="texts" :language="props.language ?? 'en'" :changes="changes" />
  <ChangesView :workflow="workflow" :texts="texts" :language="props.language ?? 'en'" :changes="changes" />
</template>
