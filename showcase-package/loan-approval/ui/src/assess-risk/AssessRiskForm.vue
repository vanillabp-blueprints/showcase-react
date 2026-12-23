<!--
  The form of the user task "Assess risk". The case data the risk analyst needs is on top, read
  only: the customer, the amount, the term, the purpose, the score, the risk class and the
  documents with the results of their checks. Below are the recommendation (approve or reject),
  the collateral, the comment, the button "Save" and the button "Complete".

  "Save" keeps the entries as a draft with the task: whoever opens the task next sees it, and
  nothing else does. The collateral is required for the risk class HIGH, the recommendation and
  the comment always; the module checks it and names every wrong field. The module decides who
  may work on the task: it asks the cockpit who is logged in and answers 403 to everybody but the
  risk team. The form shows that as text and does not hide anything on its own.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type AssessRiskForm, type CaseDocument, type Problem } from '@gui-client';
import { assessRiskTextsOf } from '@shared';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  userTask?: BcElementProps['userTask'];
  showNotification: BcElementProps['showNotification'];
}>();

type Failure = 'notAllowed' | 'notOpen' | 'failed';

const longestCollateral = 500;
const longestComment = 1000;

const texts = computed(() => assessRiskTextsOf(props.language));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));

const form = ref<AssessRiskForm>();
const recommendation = ref<'APPROVE' | 'REJECT' | ''>('');
const collateral = ref('');
const comment = ref('');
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
    const loaded = await loanApproval.getAssessRiskForm({ loanRequestNumber: number, taskId: id });
    if (!current) return;
    form.value = loaded;
    recommendation.value = loaded.recommendation ?? '';
    collateral.value = loaded.collateral ?? '';
    comment.value = loaded.comment ?? '';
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
const isHigh = computed(() => form.value?.riskClass === 'HIGH');
// A task which is done, or which the user only reads, shows everything and no working buttons.
const readOnly = computed(() => state.value !== 'open' || form.value === undefined || form.value.readOnly === true);
const collateralIsTooLong = computed(() => collateral.value.length > longestCollateral);
const commentIsTooLong = computed(() => comment.value.length > longestComment);
const canComplete = computed(() => recommendation.value !== '' && comment.value.trim() !== '' && (!isHigh.value || collateral.value.trim() !== ''));

/** What the check decided about a document, with the reason and the note of a rejection. */
const resultOf = (document: CaseDocument) => {
  if (!document.decision) return texts.value.notChecked;
  if (document.decision === 'ACCEPT') return texts.value.accepted;
  const reason = document.reason ? texts.value.reasons[document.reason] ?? document.reason : '';
  return [texts.value.rejected, reason, document.note].filter(Boolean).join(', ');
};

/** The text under a field the module refused, or nothing. */
const problemText = (field: 'recommendation' | 'collateral' | 'comment') => {
  if (!wrongFields.value.includes(field)) return undefined;
  return wrongCodes.value[field] === 'TOO_LONG' ? texts.value.problems.tooLong[field as 'collateral' | 'comment'] : texts.value.problems[field];
};

const input = () => ({
  recommendation: recommendation.value === '' ? undefined : recommendation.value,
  collateral: collateral.value === '' ? undefined : collateral.value,
  comment: comment.value === '' ? undefined : comment.value,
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
  if (await run(() => loanApproval.saveAssessRiskDraft({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, assessRiskInput: input() }))) {
    saved.value = true;
    state.value = 'open';
  }
}

async function complete() {
  if (await run(() => loanApproval.completeAssessRisk({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, assessRiskInput: input() }))) {
    state.value = 'completed';
    // A cockpit which cannot show notifications refuses. The form says it anyway.
    props.showNotification({ level: 'success', text: texts.value.completedNotification }).catch(() => {});
  }
}
</script>

<template>
  <section data-testid="assess-risk">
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

      <fieldset class="check-group">
        <legend>{{ texts.recommendation }}</legend>
        <label class="check">
          <input v-model="recommendation" type="radio" value="APPROVE" name="recommendation" data-testid="recommendation-approve" :disabled="readOnly" />
          {{ texts.approve }}
        </label>
        <label class="check">
          <input v-model="recommendation" type="radio" value="REJECT" name="recommendation" data-testid="recommendation-reject" :disabled="readOnly" />
          {{ texts.reject }}
        </label>
      </fieldset>
      <p v-if="problemText('recommendation')" class="problem" role="alert" data-testid="problem-recommendation">{{ problemText('recommendation') }}</p>

      <label class="field">
        {{ texts.collateral }}
        <textarea v-model="collateral" rows="3" data-testid="collateral" :maxlength="longestCollateral + 1" :disabled="readOnly"></textarea>
        <span class="hint" :class="{ problem: collateralIsTooLong }">{{ texts.collateralHint }} ({{ collateral.length }})</span>
        <span v-if="isHigh" class="hint" data-testid="collateral-required">{{ texts.collateralRequiredForHigh }}</span>
      </label>
      <p v-if="problemText('collateral')" class="problem" role="alert" data-testid="problem-collateral">{{ problemText('collateral') }}</p>

      <label class="field">
        {{ texts.comment }}
        <textarea v-model="comment" rows="4" data-testid="comment" :maxlength="longestComment + 1" :disabled="readOnly"></textarea>
        <span class="hint" :class="{ problem: commentIsTooLong }">{{ texts.commentHint }} ({{ comment.length }})</span>
      </label>
      <p v-if="problemText('comment')" class="problem" role="alert" data-testid="problem-comment">{{ problemText('comment') }}</p>

      <p v-if="state === 'completed'" class="hint" role="status" data-testid="completed">{{ texts.completed }}</p>
      <p v-if="saved" class="hint" role="status" data-testid="saved">{{ texts.saved }}</p>
      <div class="buttons">
        <button type="button" data-testid="save" :disabled="readOnly" @click="save">{{ texts.save }}</button>
        <button type="button" class="primary" data-testid="complete" :disabled="readOnly || !canComplete" @click="complete">{{ texts.complete }}</button>
      </div>
    </template>
    <p v-if="failure" class="problem" role="alert" :data-testid="`problem-${failure}`">{{ texts[failure] }}</p>
  </section>
</template>
