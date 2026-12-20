<!--
  The form of the user task "Approve loan". The case data the approver needs is on top, read only:
  everything of "Assess risk" (customer, amount, term, purpose, score, risk class, documents with
  their results), and the risk assessment with who did it: the recommendation, the collateral and
  the comment. Below are the decision (approve or reject), the reason, the button "Save" and the
  button "Complete".

  Four eyes: the module tells the form that it is read only for the person who assessed the risk of
  this loan and for the person who requested it. Then the form shows everything, a note, and no
  buttons. The module refuses them anyway if they call it with a link, so this is the text of the
  rule and not the rule. The reason is required for a rejection and optional for an approval.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type ApproveLoanForm, type CaseDocument, type Problem } from '@gui-client';
import { approveLoanTextsOf } from '@shared';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  userTask?: BcElementProps['userTask'];
  showNotification: BcElementProps['showNotification'];
}>();

type Failure = 'notAllowed' | 'notOpen' | 'failed';

const longestReason = 1000;

const texts = computed(() => approveLoanTextsOf(props.language));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));

const form = ref<ApproveLoanForm>();
const decision = ref<'APPROVE' | 'REJECT' | ''>('');
const reason = ref('');
const state = ref<'loading' | 'open' | 'running' | 'completed'>('loading');
const failure = ref<Failure>();
const wrongFields = ref<string[]>([]);
const wrongCodes = ref<Record<string, string>>({});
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

/** The fields the module names when it refuses the entries (400), with what is wrong with each. */
const problemsOf = (error: unknown): Problem[] =>
  (error instanceof ResponseError ? (error.body as { problems?: Problem[] } | undefined)?.problems : undefined) ?? [];

// The cockpit hands over a new user task object whenever it sets any property, the language for
// example. The ids stay the same then, so only a change of the ids loads the form again.
watch([loanRequestNumber, taskId], async ([number, id], _, onCleanup) => {
  if (!number || !id) return;
  let current = true;
  onCleanup(() => { current = false; });
  state.value = 'loading';
  failure.value = undefined;
  try {
    const loaded = await loanApproval.getApproveLoanForm({ loanRequestNumber: number, taskId: id });
    if (!current) return;
    form.value = loaded;
    decision.value = loaded.decision ?? '';
    reason.value = loaded.reason ?? '';
    state.value = 'open';
  } catch (error) {
    if (!current) return;
    failure.value = failureOf(error);
    state.value = 'open';
  }
}, { immediate: true });

const money = (value: number | undefined) =>
  `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value ?? 0)} EUR`;
const amount = computed(() => money(form.value?.amount));
/** Four eyes: the analyst and the requester read the task and do not decide it. */
const fourEyes = computed(() => form.value?.readOnly === true);
const readOnly = computed(() => state.value !== 'open' || form.value === undefined || fourEyes.value);
const reasonIsTooLong = computed(() => reason.value.length > longestReason);
const canComplete = computed(() => decision.value !== '' && (decision.value !== 'REJECT' || reason.value.trim() !== ''));

/** What the check decided about a document, with the reason and the note of a rejection. */
const resultOf = (document: CaseDocument) => {
  if (!document.decision) return texts.value.notChecked;
  if (document.decision === 'ACCEPT') return texts.value.accepted;
  const why = document.reason ? texts.value.reasons[document.reason] ?? document.reason : '';
  return [texts.value.rejected, why, document.note].filter(Boolean).join(', ');
};

/** The text under a field the module refused, or nothing. */
const problemText = (field: 'decision' | 'reason') => {
  if (!wrongFields.value.includes(field)) return undefined;
  return field === 'reason' && wrongCodes.value[field] === 'TOO_LONG' ? texts.value.problems.reasonTooLong : texts.value.problems[field];
};

const input = () => ({
  decision: decision.value === '' ? undefined : decision.value,
  reason: reason.value === '' ? undefined : reason.value,
});

async function run(action: () => Promise<unknown>) {
  state.value = 'running';
  failure.value = undefined;
  wrongFields.value = [];
  wrongCodes.value = {};
  saved.value = false;
  try {
    await action();
    return true;
  } catch (error) {
    if (error instanceof ResponseError && error.response.status === 400) {
      const problems = problemsOf(error);
      wrongFields.value = problems.map((problem) => problem.field);
      wrongCodes.value = Object.fromEntries(problems.map((problem) => [problem.field, problem.code]));
    } else failure.value = failureOf(error);
    state.value = 'open';
    return false;
  }
}

async function save() {
  if (await run(() => loanApproval.saveApproveLoanDraft({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, approveLoanInput: input() }))) {
    saved.value = true;
    state.value = 'open';
  }
}

async function complete() {
  if (await run(() => loanApproval.completeApproveLoan({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, approveLoanInput: input() }))) {
    state.value = 'completed';
    // A cockpit which cannot show notifications refuses. The form says it anyway.
    props.showNotification({ level: 'success', text: texts.value.completedNotification }).catch(() => {});
  }
}
</script>

<template>
  <section data-testid="approve-loan">
    <p v-if="state === 'loading'" class="hint">{{ texts.loading }}</p>
    <template v-if="form">
      <h2>{{ texts.caseData }}</h2>
      <dl>
        <dt>{{ texts.loanRequest }}</dt>
        <dd data-testid="loan-request">{{ form.loanRequestNumber }}</dd>
        <dt>{{ texts.customer }}</dt>
        <dd data-testid="customer-name">{{ form.customerName }}</dd>
        <dt>{{ texts.amount }}</dt>
        <dd data-testid="amount">{{ amount }}</dd>
        <dt>{{ texts.term }}</dt>
        <dd data-testid="term">{{ form.termMonths }} {{ texts.months }}</dd>
        <dt>{{ texts.purpose }}</dt>
        <dd data-testid="purpose">{{ form.purpose }}</dd>
        <dt>{{ texts.score }}</dt>
        <dd data-testid="score">{{ form.score }}</dd>
        <dt>{{ texts.riskClass }}</dt>
        <dd data-testid="risk-class">{{ texts.riskClasses[form.riskClass] ?? form.riskClass }}</dd>
      </dl>

      <h3>{{ texts.documents }}</h3>
      <table v-if="form.documents.length" data-testid="documents">
        <thead>
          <tr><th>{{ texts.documentType }}</th><th>{{ texts.archiveReference }}</th><th>{{ texts.result }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="document in form.documents" :key="document.archiveReference" data-testid="document">
            <td>{{ texts.documentTypes[document.documentType] ?? document.documentType }}</td>
            <td>{{ document.archiveReference }}</td>
            <td data-testid="document-result">{{ resultOf(document) }}</td>
          </tr>
        </tbody>
      </table>

      <h3>{{ texts.assessment }}</h3>
      <dl data-testid="assessment">
        <dt>{{ texts.assessedBy }}</dt>
        <dd data-testid="assessed-by">{{ form.assessedBy ?? '-' }}</dd>
        <dt>{{ texts.recommendation }}</dt>
        <dd data-testid="recommendation">{{ form.recommendation ? texts.recommendations[form.recommendation] : '-' }}</dd>
        <dt>{{ texts.collateral }}</dt>
        <dd data-testid="collateral">{{ form.collateral ?? '-' }}</dd>
        <dt>{{ texts.comment }}</dt>
        <dd data-testid="assessment-comment">{{ form.comment ?? '-' }}</dd>
      </dl>

      <p v-if="fourEyes" class="hint" role="note" data-testid="four-eyes">{{ texts.fourEyes }}</p>

      <fieldset class="check-group">
        <legend>{{ texts.decision }}</legend>
        <label class="check">
          <input v-model="decision" type="radio" value="APPROVE" name="decision" data-testid="decision-approve" :disabled="readOnly" />
          {{ texts.approve }}
        </label>
        <label class="check">
          <input v-model="decision" type="radio" value="REJECT" name="decision" data-testid="decision-reject" :disabled="readOnly" />
          {{ texts.reject }}
        </label>
      </fieldset>
      <p v-if="problemText('decision')" class="problem" role="alert" data-testid="problem-decision">{{ problemText('decision') }}</p>

      <label class="field">
        {{ texts.reason }}
        <textarea v-model="reason" rows="4" data-testid="reason" :maxlength="longestReason + 1" :disabled="readOnly"></textarea>
        <span class="hint" :class="{ problem: reasonIsTooLong }">{{ texts.reasonHint }} ({{ reason.length }})</span>
      </label>
      <p v-if="problemText('reason')" class="problem" role="alert" data-testid="problem-reason">{{ problemText('reason') }}</p>

      <p v-if="state === 'completed'" class="hint" role="status" data-testid="completed">{{ texts.completed }}</p>
      <p v-if="saved" class="hint" role="status" data-testid="saved">{{ texts.saved }}</p>
      <div v-if="!fourEyes" class="buttons">
        <button type="button" data-testid="save" :disabled="readOnly" @click="save">{{ texts.save }}</button>
        <button type="button" class="primary" data-testid="complete" :disabled="readOnly || !canComplete" @click="complete">{{ texts.complete }}</button>
      </div>
    </template>
    <p v-if="failure" class="problem" role="alert" :data-testid="`problem-${failure}`">{{ texts[failure] }}</p>
  </section>
</template>
