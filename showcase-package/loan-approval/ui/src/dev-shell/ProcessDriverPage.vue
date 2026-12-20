<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { client, ProcessDriverApi, type Reached } from '@generated';
import { textsOf } from '@shared';

// The page of the dev shell "Process driver": the states come from the driver, never from a list
// of its own, and a click brings a new case to the chosen state through the generated client.
const props = defineProps<{ currentUser?: { id: string }; language: string }>();

// The dev server forwards /wm/<module id> to the workflow module, with /wm taken off.
client.setConfig({ baseUrl: '/wm' });
const driver = new ProcessDriverApi();

const texts = computed(() => textsOf(props.language));
const states = ref<string[]>([]);
const chosen = ref('');
const reached = ref<Reached | undefined>();
const failure = ref('');
const off = ref(false);

onMounted(async () => {
  try {
    states.value = await driver.states();
    chosen.value = states.value[0] ?? '';
  } catch {
    // The driver answers only where the profile test-driver and process-driver.enabled switch it on.
    off.value = true;
  }
});

const advance = async () => {
  failure.value = '';
  reached.value = undefined;
  try {
    reached.value = await driver.advanceTo({ state: chosen.value });
  } catch (error) {
    failure.value = typeof error === 'string' ? error : String(error);
  }
};
</script>

<template>
  <section data-testid="process-driver">
    <h2>{{ texts.title }}</h2>
    <p>{{ texts.intro }}</p>
    <p v-if="off" role="alert" data-testid="driver-off">{{ texts.off }}</p>
    <template v-else>
      <label>
        {{ texts.state }}
        <select v-model="chosen" data-testid="state">
          <option v-for="state in states" :key="state" :value="state">{{ state }}</option>
        </select>
      </label>
      <button type="button" data-testid="advance" :disabled="chosen === ''" @click="advance">{{ texts.advance }}</button>
      <p v-if="failure" role="alert" data-testid="failure">{{ texts.failed }}: {{ failure }}</p>
      <dl v-if="reached" data-testid="reached">
        <dt>{{ texts.reached }}</dt>
        <dd>{{ reached.state }}</dd>
        <dt>{{ texts.caseId }}</dt>
        <dd>{{ reached.caseId ?? '-' }}</dd>
        <dt>{{ texts.userTask }}</dt>
        <dd>{{ reached.userTaskId ?? texts.noUserTask }}</dd>
      </dl>
    </template>
  </section>
</template>
