<!--
  The process of the case: the BPMN model drawn with bpmn-js, the step where the case stands now
  marked, the steps it passed marked, and the list of the steps with start and end time.

  The component loads the diagram and the history from the module API. At the same time it imports
  ./draw-process.ts with import(). That file brings bpmn-js, so bpmn-js is a chunk of its own, and
  the browser loads it only when a page draws a process. The cockpit sets the property 'workflow'
  again when the case changes, and the component then reads the history again and draws it anew.
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, toRef, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, type ProcessElement } from '@gui-client';
import { problemOf, type CaseProblem } from './use-case.ts';
import type { CaseTexts } from '@shared';

const props = defineProps<{ workflow?: BcElementProps['workflow']; texts: CaseTexts; language: string; changes?: number }>();
const workflow = toRef(props, 'workflow');
const diagram = ref<HTMLDivElement>();
const state = ref<'loading' | 'drawn' | CaseProblem>('loading');
const steps = ref<{ elementId: string; name: string; startTime?: Date; endTime?: Date; current: boolean; canceled: boolean }[]>([]);
const problem = computed(() => (state.value === 'loading' || state.value === 'drawn' ? undefined : state.value));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));
const time = (moment: Date) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'medium' }).format(moment);

let removeDiagram: (() => void) | undefined;
let drawing = 0;

const dateOf = (moment: string | undefined) => (moment ? new Date(moment) : undefined);
const asText = async (xml: unknown) => (typeof xml === 'string' ? xml : (xml as Blob).text());

async function draw(loanRequestNumber: string) {
  const run = ++drawing;
  try {
    // The OpenAPI file says application/xml, so the client gives the XML as a Blob.
    const [xml, history, { drawProcess }] = await Promise.all([
      loanApproval.getProcessDiagram({ loanRequestNumber }),
      loanApproval.getProcessHistory({ loanRequestNumber }),
      import('./draw-process.ts'),
    ]);
    const bpmnXml = await asText(xml);
    if (run !== drawing || !diagram.value) return;
    const drawn = await drawProcess(diagram.value, bpmnXml, history);
    if (run !== drawing) {
      drawn.remove();
      return;
    }
    removeDiagram?.();
    removeDiagram = drawn.remove;
    const current = (element: ProcessElement) => !element.endTime && !element.canceled;
    // Only elements with a name are steps somebody knows. The flows and the process itself have none.
    steps.value = history.elements
      .filter((element) => drawn.nameOf(element.elementId))
      .map((element) => ({
        elementId: element.elementId,
        name: drawn.nameOf(element.elementId) as string,
        startTime: dateOf(element.startTime),
        endTime: dateOf(element.endTime),
        current: current(element),
        canceled: element.canceled === true,
      }));
    state.value = 'drawn';
  } catch (error) {
    if (run === drawing) state.value = problemOf(error);
  }
}

// The cockpit sets 'workflow' again whenever the case changes, as a new object. So the watcher
// looks at what tells such a change, not at the object. The diagram is in the template from the
// start, so it is there when the first run draws.
watch(
  () => [workflow.value?.businessId, workflow.value?.updatedAt, workflow.value?.endedAt, props.changes] as const,
  ([number]) => { if (number) draw(String(number)); },
  { immediate: true, flush: 'post' },
);

onBeforeUnmount(() => {
  drawing += 1;
  removeDiagram?.();
});
</script>

<template>
  <section data-testid="process-view">
    <h2>{{ texts.process }}</h2>
    <p v-if="problem" class="problem" role="alert" data-testid="process-error">{{ texts[problem] }}</p>
    <p v-if="state === 'loading'" class="hint" data-testid="process-loading">{{ texts.loading }}</p>
    <div ref="diagram" class="diagram" data-testid="process-diagram" :hidden="problem !== undefined" />
    <ul v-if="state === 'drawn'" class="legend">
      <li class="passed">{{ texts.stepPassed }}</li>
      <li class="current">{{ texts.stepCurrent }}</li>
    </ul>
    <h3 v-if="state === 'drawn'">{{ texts.steps }}</h3>
    <table v-if="state === 'drawn' && steps.length" data-testid="process-steps">
      <thead>
        <tr><th>{{ texts.step }}</th><th>{{ texts.started }}</th><th>{{ texts.ended }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="(step, index) in steps" :key="index" :class="{ current: step.current }" data-testid="process-step" :data-current="step.current">
          <td>{{ step.name }}</td>
          <td data-testid="process-step-start">{{ step.startTime ? time(step.startTime) : '' }}</td>
          <td data-testid="process-step-end">{{ step.endTime ? time(step.endTime) : step.canceled ? texts.stepCanceled : texts.stepRunning }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
