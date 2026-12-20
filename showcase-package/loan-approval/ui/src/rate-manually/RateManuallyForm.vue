<!--
  The form of the user task "Rate customer manually". The case data the analyst needs is on top,
  read only: the customer, who asked for which case, and when the agency was asked. Below are the
  score, the source, the button "Save" and the button "Complete".

  "Save" keeps the entries as a draft with the task: whoever opens the task next sees it, and
  nothing else does. "Complete" sends the score to the case which asked. The module decides who
  may work on the task: it asks the cockpit who is logged in and answers 403 to everybody but the
  risk team. The form shows that as text and does not hide anything on its own.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type Problem, type RateManuallyForm } from '@gui-client';
import { rateManuallyTextsOf } from '@shared';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  userTask?: BcElementProps['userTask'];
  showNotification: BcElementProps['showNotification'];
}>();

type Failure = 'notAllowed' | 'notOpen' | 'failed';

const texts = computed(() => rateManuallyTextsOf(props.language));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));

const form = ref<RateManuallyForm>();
const score = ref<number | string>('');
const source = ref('');
const state = ref<'loading' | 'open' | 'running' | 'completed'>('loading');
const failure = ref<Failure>();
const problems = ref<Problem[]>([]);
const saved = ref(false);

/** The business id of the task is the number of the credit check. */
const creditCheckNumber = computed(() => props.userTask?.businessId);
const taskId = computed(() => props.userTask?.id);

const failureOf = (error: unknown): Failure => {
  if (!(error instanceof ResponseError)) return 'failed';
  if (error.response.status === 403) return 'notAllowed';
  if (error.response.status === 404) return 'notOpen';
  return 'failed';
};

/** The problems the module names when it refuses the entries (400). */
const problemsOf = (error: unknown): Problem[] =>
  (error instanceof ResponseError ? (error.body as { problems?: Problem[] } | undefined)?.problems : undefined) ?? [];

// The cockpit hands over a new user task object whenever it sets any property, the language for
// example. The ids stay the same then, so only a change of the ids loads the form again.
watch([creditCheckNumber, taskId], async ([number, id], _, onCleanup) => {
  if (!number || !id) return;
  let current = true;
  onCleanup(() => { current = false; });
  state.value = 'loading';
  failure.value = undefined;
  try {
    const loaded = await loanApproval.getRateManuallyForm({ creditCheckNumber: number, taskId: id });
    if (!current) return;
    form.value = loaded;
    score.value = loaded.score ?? '';
    source.value = loaded.source ?? '';
    state.value = 'open';
  } catch (error) {
    if (!current) return;
    failure.value = failureOf(error);
    state.value = 'open';
  }
}, { immediate: true });

const agencyAskedAt = computed(() => (form.value?.agencyAskedAt ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(form.value.agencyAskedAt)) : ''));
// A task which is done, or which the user only reads, shows everything and no working buttons.
const readOnly = computed(() => state.value !== 'open' || form.value === undefined || form.value.readOnly === true);
const problemOf = (field: 'score' | 'source') => problems.value.find((problem) => problem.field === field)?.code;

/** An empty field is left out, so the module says it is missing. Text which is no whole number is sent as it is and refused. */
const input = () => {
  // A number field gives a number once it holds one, and an empty text while it is empty.
  const text = String(score.value ?? '').trim();
  return { ...(text === '' ? {} : { score: Number(text) }), ...(source.value === '' ? {} : { source: source.value }) };
};

async function run(action: () => Promise<unknown>) {
  state.value = 'running';
  failure.value = undefined;
  problems.value = [];
  saved.value = false;
  try {
    await action();
    return true;
  } catch (error) {
    if (error instanceof ResponseError && error.response.status === 400) problems.value = problemsOf(error);
    else failure.value = failureOf(error);
    state.value = 'open';
    return false;
  }
}

async function save() {
  if (await run(() => loanApproval.saveRateManuallyDraft({ creditCheckNumber: creditCheckNumber.value!, taskId: taskId.value!, rateManuallyInput: input() }))) {
    saved.value = true;
    state.value = 'open';
  }
}

async function complete() {
  if (await run(() => loanApproval.completeRateManually({ creditCheckNumber: creditCheckNumber.value!, taskId: taskId.value!, rateManuallyInput: input() }))) {
    state.value = 'completed';
    // A cockpit which cannot show notifications refuses. The form says it anyway.
    props.showNotification({ level: 'success', text: texts.value.completedNotification }).catch(() => {});
  }
}
</script>

<template>
  <section data-testid="rate-manually">
    <p v-if="state === 'loading'" class="hint">{{ texts.loading }}</p>
    <template v-if="form">
      <h2>{{ texts.caseData }}</h2>
      <dl>
        <dt>{{ texts.creditCheck }}</dt>
        <dd data-testid="credit-check">{{ form.creditCheckNumber }}</dd>
        <dt>{{ texts.customer }}</dt>
        <dd data-testid="customer-name">{{ form.customerName }}</dd>
        <dt>{{ texts.askedBy }}</dt>
        <dd data-testid="asked-by">{{ texts.askedByKinds[form.askedBy] ?? form.askedBy }}</dd>
        <dt>{{ texts.askingCase }}</dt>
        <dd data-testid="asking-case">{{ form.askingCaseNumber }}</dd>
        <dt>{{ texts.agencyAskedAt }}</dt>
        <dd data-testid="agency-asked-at">{{ agencyAskedAt }}</dd>
      </dl>

      <fieldset class="check-group">
        <legend>{{ texts.rating }}</legend>
        <label class="field">
          {{ texts.score }}
          <input v-model="score" type="number" min="0" max="1000" step="1" data-testid="score" :disabled="readOnly" />
        </label>
        <p v-if="problemOf('score')" class="problem" role="alert" data-testid="problem-score">{{ texts.problems.score[problemOf('score')!] ?? problemOf('score') }}</p>
        <label class="field">
          {{ texts.source }}
          <input v-model="source" type="text" data-testid="source" :placeholder="texts.sourceHint" :disabled="readOnly" />
        </label>
        <p v-if="problemOf('source')" class="problem" role="alert" data-testid="problem-source">{{ texts.problems.source[problemOf('source')!] ?? problemOf('source') }}</p>
      </fieldset>

      <p v-if="state === 'completed'" class="hint" role="status" data-testid="completed">{{ texts.completed }}</p>
      <p v-if="saved" class="hint" role="status" data-testid="saved">{{ texts.saved }}</p>
      <div class="buttons">
        <button type="button" data-testid="save" :disabled="readOnly" @click="save">{{ texts.save }}</button>
        <button type="button" class="primary" data-testid="complete" :disabled="readOnly" @click="complete">{{ texts.complete }}</button>
      </div>
    </template>
    <p v-if="failure" class="problem" role="alert" :data-testid="`problem-${failure}`">{{ texts[failure] }}</p>
  </section>
</template>
