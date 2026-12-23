<!--
  The open tasks of the case, as the cockpit has them. The page does not know the tasks of the
  module: it asks the cockpit through the case it was handed, and "Open" lets the cockpit open the
  task in its own page. The cockpit sets the property 'workflow' again when a task opens or ends,
  and the list is read again.
-->
<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue';
import type { BcElementProps, BcUserTask } from '@acme/bc-module-kit';
import type { CaseTexts } from '@shared';

const props = defineProps<{ workflow?: BcElementProps['workflow']; texts: CaseTexts; language: string; changes?: number }>();
const workflow = toRef(props, 'workflow');
const tasks = ref<BcUserTask[]>();
const failed = ref(false);
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));

const text = (value: Record<string, string> | undefined) => value?.[props.language] ?? value?.en ?? '';
const person = (value: { id: string; display?: string } | undefined) => value?.display ?? value?.id ?? '';
const groups = (task: BcUserTask) => (task.candidateGroups as { id: string; display?: string }[] | undefined)?.map(person).join(', ') ?? '';
const due = (task: BcUserTask) => (task.dueDate ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(task.dueDate as string)) : '');

let reading = 0;
watch(
  () => [workflow.value?.id, workflow.value?.updatedAt, workflow.value?.endedAt, props.changes] as const,
  async () => {
    const run = ++reading;
    try {
      // Only the open tasks, and only those the user may see.
      const found = await workflow.value?.getUserTasks(true, true);
      if (run !== reading) return;
      tasks.value = found ?? [];
      failed.value = false;
    } catch {
      if (run === reading) failed.value = true;
    }
  },
  { immediate: true },
);
</script>

<template>
  <section data-testid="open-tasks">
    <h2>{{ texts.openTasks }}</h2>
    <p v-if="failed" class="problem" role="alert" data-testid="open-tasks-error">{{ texts.openTasksFailed }}</p>
    <p v-else-if="tasks === undefined" class="hint">{{ texts.loading }}</p>
    <p v-else-if="tasks.length === 0" class="hint" data-testid="no-open-tasks">{{ texts.noOpenTasks }}</p>
    <table v-else>
      <thead>
        <tr><th>{{ texts.task }}</th><th>{{ texts.assignee }}</th><th>{{ texts.candidateGroups }}</th><th>{{ texts.dueDate }}</th><th /></tr>
      </thead>
      <tbody>
        <tr v-for="task in tasks" :key="task.id" data-testid="open-task">
          <td data-testid="open-task-title">{{ text(task.title as Record<string, string>) }}</td>
          <td>{{ person(task.assignee as { id: string; display?: string } | undefined) || texts.nobody }}</td>
          <td>{{ groups(task) }}</td>
          <td>{{ due(task) }}</td>
          <td><button type="button" data-testid="open-task-button" @click="task.open().catch(() => {})">{{ texts.openTask }}</button></td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
