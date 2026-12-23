<!--
  The part "Changes" of the case: every change of the loan request, the oldest first, with the moment,
  the person who caused it and what differs from the state before. A change which no person caused,
  such as the score of the credit check, is a change of the system. The cockpit sets the property
  'workflow' again when the case changes, and the list is read again.
-->
<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, type Change, type ChangedValue } from '@gui-client';
import { problemOf, type CaseProblem } from './use-case.ts';
import type { CaseTexts } from '@shared';

const props = defineProps<{ workflow?: BcElementProps['workflow']; texts: CaseTexts; language: string; changes?: number }>();
const workflow = toRef(props, 'workflow');
const changeList = ref<Change[]>();
const problem = ref<CaseProblem>();
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));
const time = (moment: string) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(moment));
const value = (shown: ChangedValue | undefined) => (props.language === 'de' ? shown?.de : shown?.en) ?? '';
const label = (field: string) => (props.texts.changeFields as Record<string, string>)[field] ?? field;

let reading = 0;
watch(
  () => [workflow.value?.businessId, workflow.value?.updatedAt, workflow.value?.endedAt, props.changes] as const,
  async ([number]) => {
    if (!number) return;
    const run = ++reading;
    try {
      const found = await loanApproval.getLoanRequestChanges({ loanRequestNumber: String(number) });
      if (run !== reading) return;
      changeList.value = found;
      problem.value = undefined;
    } catch (error) {
      if (run === reading) problem.value = problemOf(error);
    }
  },
  { immediate: true },
);
</script>

<template>
  <section data-testid="changes">
    <h2>{{ texts.changes }}</h2>
    <p v-if="problem" class="problem" role="alert" data-testid="changes-error">{{ texts.changesFailed }}</p>
    <p v-else-if="changeList === undefined" class="hint">{{ texts.loading }}</p>
    <p v-else-if="changeList.length === 0" class="hint" data-testid="no-changes">{{ texts.noChanges }}</p>
    <table v-else>
      <thead>
        <tr><th>{{ texts.changedAt }}</th><th>{{ texts.changedBy }}</th><th>{{ texts.changedWhat }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="change in changeList" :key="change.revision" data-testid="change">
          <td data-testid="change-at">{{ time(change.at) }}</td>
          <td data-testid="change-by">{{ change.bySystem ? texts.theSystem : change.by }}</td>
          <td>
            <ul class="changed-values">
              <li v-for="field in change.changes" :key="field.field" data-testid="change-field" :data-field="field.field">
                <strong>{{ label(field.field) }}</strong>:
                <template v-if="field.from"><span class="was">{{ value(field.from) }}</span> &rarr; </template>
                <span class="is">{{ field.to ? value(field.to) : texts.removed }}</span>
              </li>
            </ul>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
