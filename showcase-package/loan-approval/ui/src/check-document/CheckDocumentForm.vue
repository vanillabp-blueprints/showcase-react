<!--
  The form of the user task "Check document". The case data the clerk needs is on top, read only:
  the customer, the type of the document, its reference in the archive and the amount. Below are
  the decision (accept or reject), the reason for a rejection, a note, the button "Save" and the
  button "Complete".

  "Save" keeps the entries as a draft with the task: whoever opens the task next sees it, and
  nothing else does. "Complete" makes the decision count. The module decides who may work on the
  task: it asks the cockpit who is logged in and answers 403 to everybody but the back office. The
  form shows that as text and does not hide anything on its own.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type CheckDocumentForm, type DocumentDecision, type Problem, type RejectionReason } from '@gui-client';
import { checkDocumentTextsOf } from '@shared';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  userTask?: BcElementProps['userTask'];
  showNotification: BcElementProps['showNotification'];
}>();

type Failure = 'notAllowed' | 'notOpen' | 'failed';

const texts = computed(() => checkDocumentTextsOf(props.language));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));
const reasons: RejectionReason[] = ['UNREADABLE', 'EXPIRED', 'WRONG_PERSON', 'INCOMPLETE', 'OTHER'];
const longestNote = 500;

const form = ref<CheckDocumentForm>();
const decision = ref<DocumentDecision | ''>('');
const reason = ref<RejectionReason | ''>('');
const note = ref('');
const state = ref<'loading' | 'open' | 'running' | 'completed'>('loading');
const failure = ref<Failure>();
const wrongFields = ref<string[]>([]);
const saved = ref(false);

/** The business id of the task is the number of the loan request. */
const loanRequestNumber = computed(() => props.userTask?.businessId);
const taskId = computed(() => props.userTask?.id);

const failureOf = (error: unknown): Failure => {
  if (!(error instanceof ResponseError)) return 'failed';
  if (error.response.status === 403) return 'notAllowed';
  if (error.response.status === 404) return 'notOpen';
  return 'failed';
};

/** The fields the module names when it refuses the entries (400), as the keys of the texts of the problems. */
const wrongFieldsOf = (error: unknown): string[] => {
  const problems = (error instanceof ResponseError ? (error.body as { problems?: Problem[] } | undefined)?.problems : undefined) ?? [];
  return problems.map((problem) => (problem.code === 'TOO_LONG' ? 'tooLong' : problem.field));
};

// The cockpit hands over a new user task object whenever it sets any property, the language for
// example. The ids stay the same then, so only a change of the ids loads the form again.
watch([loanRequestNumber, taskId], async ([number, id], _, onCleanup) => {
  if (!number || !id) return;
  let current = true;
  onCleanup(() => { current = false; });
  state.value = 'loading';
  failure.value = undefined;
  try {
    const loaded = await loanApproval.getCheckDocumentForm({ loanRequestNumber: number, taskId: id });
    if (!current) return;
    form.value = loaded;
    decision.value = loaded.decision ?? '';
    reason.value = loaded.reason ?? '';
    note.value = loaded.note ?? '';
    state.value = 'open';
  } catch (error) {
    if (!current) return;
    failure.value = failureOf(error);
    state.value = 'open';
  }
}, { immediate: true });

const amount = computed(() => `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(form.value?.amount ?? 0)} EUR`);
// A task which is done, or which the user only reads, shows everything and no working buttons.
const readOnly = computed(() => state.value !== 'open' || form.value === undefined || form.value.readOnly === true);
const noteIsTooLong = computed(() => note.value.length > longestNote);

/** What the form sends. A reason belongs to a rejection only. */
const input = () => ({
  decision: decision.value || undefined,
  reason: decision.value === 'REJECT' ? reason.value || undefined : undefined,
  note: note.value || undefined,
});

async function run(action: () => Promise<unknown>) {
  state.value = 'running';
  failure.value = undefined;
  wrongFields.value = [];
  saved.value = false;
  try {
    await action();
    return true;
  } catch (error) {
    if (error instanceof ResponseError && error.response.status === 400) wrongFields.value = wrongFieldsOf(error);
    else failure.value = failureOf(error);
    state.value = 'open';
    return false;
  }
}

async function save() {
  if (await run(() => loanApproval.saveCheckDocumentDraft({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, checkDocumentInput: input() }))) {
    saved.value = true;
    state.value = 'open';
  }
}

async function complete() {
  if (await run(() => loanApproval.completeCheckDocument({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, checkDocumentInput: input() }))) {
    state.value = 'completed';
    // A cockpit which cannot show notifications refuses. The form says it anyway.
    props.showNotification({ level: 'success', text: texts.value.completedNotification }).catch(() => {});
  }
}
</script>

<template>
  <section data-testid="check-document">
    <p v-if="state === 'loading'" class="hint">{{ texts.loading }}</p>
    <template v-if="form">
      <h2>{{ texts.caseData }}</h2>
      <dl>
        <dt>{{ texts.loanRequest }}</dt>
        <dd data-testid="loan-request">{{ form.loanRequestNumber }}</dd>
        <dt>{{ texts.customer }}</dt>
        <dd data-testid="customer-name">{{ form.customerName }}</dd>
        <dt>{{ texts.documentType }}</dt>
        <dd data-testid="document-type">{{ texts.documentTypes[form.documentType] ?? form.documentType }}</dd>
        <dt>{{ texts.archiveReference }}</dt>
        <dd data-testid="archive-reference">{{ form.archiveReference }}</dd>
        <dt>{{ texts.amount }}</dt>
        <dd data-testid="amount">{{ amount }}</dd>
      </dl>

      <fieldset class="check-group">
        <legend>{{ texts.decision }}</legend>
        <label class="check">
          <input v-model="decision" type="radio" value="ACCEPT" name="decision" data-testid="decision-accept" :disabled="readOnly" />
          {{ texts.accept }}
        </label>
        <label class="check">
          <input v-model="decision" type="radio" value="REJECT" name="decision" data-testid="decision-reject" :disabled="readOnly" />
          {{ texts.reject }}
        </label>
      </fieldset>
      <p v-if="wrongFields.includes('decision')" class="problem" role="alert" data-testid="problem-decision">{{ texts.problems.decision }}</p>

      <template v-if="decision === 'REJECT'">
        <label class="field">
          {{ texts.reason }}
          <select v-model="reason" data-testid="reason" :disabled="readOnly">
            <option value="">{{ texts.reasonChoose }}</option>
            <option v-for="candidate in reasons" :key="candidate" :value="candidate">{{ texts.reasons[candidate] }}</option>
          </select>
        </label>
        <p v-if="wrongFields.includes('reason')" class="problem" role="alert" data-testid="problem-reason">{{ texts.problems.reason }}</p>
      </template>

      <label class="field">
        {{ texts.note }}
        <textarea v-model="note" rows="3" data-testid="note" :maxlength="longestNote + 1" :disabled="readOnly"></textarea>
        <span class="hint" :class="{ problem: noteIsTooLong }">{{ texts.noteHint }} ({{ note.length }})</span>
        <span v-if="decision === 'REJECT' && reason === 'OTHER'" class="hint" data-testid="note-required">{{ texts.noteRequiredForOther }}</span>
      </label>
      <p v-if="wrongFields.includes('note')" class="problem" role="alert" data-testid="problem-note">{{ texts.problems.note }}</p>
      <p v-if="wrongFields.includes('tooLong')" class="problem" role="alert" data-testid="problem-too-long">{{ texts.problems.tooLong }}</p>

      <p v-if="state === 'completed'" class="hint" role="status" data-testid="completed">{{ texts.completed }}</p>
      <p v-if="saved" class="hint" role="status" data-testid="saved">{{ texts.saved }}</p>
      <div class="buttons">
        <button type="button" data-testid="save" :disabled="readOnly" @click="save">{{ texts.save }}</button>
        <button type="button" class="primary" data-testid="complete" :disabled="readOnly || decision === ''" @click="complete">{{ texts.complete }}</button>
      </div>
    </template>
    <p v-if="failure" class="problem" role="alert" :data-testid="`problem-${failure}`">{{ texts[failure] }}</p>
  </section>
</template>
