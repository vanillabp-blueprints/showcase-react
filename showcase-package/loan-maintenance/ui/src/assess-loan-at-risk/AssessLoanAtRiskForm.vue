<!--
  The form of the user task "Assess loan at risk". The case data the risk analyst needs is on top,
  read only: the customer, the loan account, the amount, the payout date, the last known score, the
  new score, whether the loan is on the watch list, and the earlier reviews of the loan. Below are
  the decision (no action, put on the watch list, take off the watch list), the comment, the button
  "Save" and the button "Complete".

  "Save" keeps the entries as a draft with the task: whoever opens the task next sees it, and
  nothing else does. The decision is required, the comment unless there is no action, and a loan is
  taken off the watch list only if it is on it. The module checks it and names every wrong field.
  The module decides who may work on the task: it asks the cockpit who is logged in and answers 403
  to everybody but the risk team. The form shows that as text and does not hide anything on its own.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanMaintenance, ResponseError, type AssessLoanAtRiskForm, type LoanDecision, type Problem } from '@gui-client';
import { assessLoanAtRiskTextsOf } from '@shared';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  userTask?: BcElementProps['userTask'];
  showNotification: BcElementProps['showNotification'];
}>();

type Failure = 'notAllowed' | 'notOpen' | 'failed';

const longestComment = 1000;

const texts = computed(() => assessLoanAtRiskTextsOf(props.language));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));

const form = ref<AssessLoanAtRiskForm>();
const decision = ref<LoanDecision | ''>('');
const comment = ref('');
const state = ref<'loading' | 'open' | 'running' | 'completed'>('loading');
const failure = ref<Failure>();
const wrongFields = ref<string[]>([]);
const wrongCodes = ref<Record<string, string>>({});
const saved = ref(false);

/** The business id of the task is the number of the portfolio review. */
const reviewNumber = computed(() => props.userTask?.businessId);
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
watch([reviewNumber, taskId], async ([number, id], _, onCleanup) => {
  if (!number || !id) return;
  let current = true;
  onCleanup(() => { current = false; });
  state.value = 'loading';
  failure.value = undefined;
  try {
    const loaded = await loanMaintenance.getAssessLoanAtRiskForm({ reviewNumber: number, taskId: id });
    if (!current) return;
    form.value = loaded;
    decision.value = loaded.decision ?? '';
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
const day = (value: string | Date | undefined) => (value ? new Date(value).toLocaleDateString(locale.value) : '');
const amount = computed(() => money(form.value?.amount));
// A task which is done, or which the user only reads, shows everything and no working buttons.
const readOnly = computed(() => state.value !== 'open' || form.value === undefined || form.value.readOnly === true);
const commentIsTooLong = computed(() => comment.value.length > longestComment);
const canComplete = computed(() => decision.value !== '' && (decision.value === 'NO_ACTION' || comment.value.trim() !== ''));

/** What an earlier review decided, or that it needed no decision. */
const earlierDecision = (entry: { decision?: LoanDecision; decidedBy?: string }) =>
  entry.decision ? `${texts.value.decisions[entry.decision] ?? entry.decision}${entry.decidedBy ? ` (${entry.decidedBy})` : ''}` : texts.value.noDecision;

/** The text under a field the module refused, or nothing. */
const problemText = (field: 'decision' | 'comment') => {
  if (!wrongFields.value.includes(field)) return undefined;
  const code = wrongCodes.value[field];
  if (field === 'decision') return code === 'NOT_ON_WATCH_LIST' ? texts.value.problems.notOnWatchList : texts.value.problems.decision;
  return code === 'TOO_LONG' ? texts.value.problems.tooLong : texts.value.problems.comment;
};

const input = () => ({
  decision: decision.value === '' ? undefined : decision.value,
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
  if (await run(() => loanMaintenance.saveAssessLoanAtRiskDraft({ reviewNumber: reviewNumber.value!, taskId: taskId.value!, assessLoanAtRiskInput: input() }))) {
    saved.value = true;
    state.value = 'open';
  }
}

async function complete() {
  if (await run(() => loanMaintenance.completeAssessLoanAtRisk({ reviewNumber: reviewNumber.value!, taskId: taskId.value!, assessLoanAtRiskInput: input() }))) {
    state.value = 'completed';
    // A cockpit which cannot show notifications refuses. The form says it anyway.
    props.showNotification({ level: 'success', text: texts.value.completedNotification }).catch(() => {});
  }
}
</script>

<template>
  <section data-testid="assess-loan-at-risk">
    <p v-if="state === 'loading'" class="hint">{{ texts.loading }}</p>
    <template v-if="form">
      <h2>{{ texts.caseData }}</h2>
      <dl>
        <dt>{{ texts.portfolioReview }}</dt>
        <dd data-testid="review">{{ form.reviewNumber }}</dd>
        <dt>{{ texts.loanAccount }}</dt>
        <dd data-testid="loan-account">{{ form.loanAccountNumber }}</dd>
        <dt>{{ texts.customer }}</dt>
        <dd data-testid="customer-name">{{ form.customerName }}</dd>
        <dt>{{ texts.amount }}</dt>
        <dd data-testid="amount">{{ amount }}</dd>
        <dt>{{ texts.payoutDate }}</dt>
        <dd data-testid="payout-date">{{ day(form.payoutDate) }}</dd>
        <dt>{{ texts.oldScore }}</dt>
        <dd data-testid="old-score">{{ form.oldScore }}</dd>
        <dt>{{ texts.newScore }}</dt>
        <dd data-testid="new-score">{{ form.newScore }}</dd>
        <dt>{{ texts.watchList }}</dt>
        <dd data-testid="watch-list">{{ form.onWatchList ? texts.yes : texts.no }}</dd>
      </dl>

      <h3>{{ texts.history }}</h3>
      <p v-if="form.history.length === 0" class="hint" data-testid="no-history">{{ texts.noHistory }}</p>
      <table v-else data-testid="history">
        <thead>
          <tr><th>{{ texts.review }}</th><th>{{ texts.reviewedAt }}</th><th>{{ texts.scores }}</th><th>{{ texts.earlierDecision }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="entry in form.history" :key="entry.reviewNumber" data-testid="history-entry">
            <td>{{ entry.reviewNumber }}</td>
            <td>{{ day(entry.reviewedAt) }}</td>
            <td>{{ entry.oldScore }} → {{ entry.newScore }}</td>
            <td data-testid="history-decision">{{ earlierDecision(entry) }}</td>
          </tr>
        </tbody>
      </table>

      <fieldset class="check-group">
        <legend>{{ texts.decision }}</legend>
        <label class="check">
          <input v-model="decision" type="radio" value="NO_ACTION" name="decision" data-testid="decision-no-action" :disabled="readOnly" />
          {{ texts.noAction }}
        </label>
        <label class="check">
          <input v-model="decision" type="radio" value="PUT_ON_WATCH_LIST" name="decision" data-testid="decision-put-on" :disabled="readOnly" />
          {{ texts.putOnWatchList }}
        </label>
        <label v-if="form.onWatchList" class="check">
          <input v-model="decision" type="radio" value="TAKE_OFF_WATCH_LIST" name="decision" data-testid="decision-take-off" :disabled="readOnly" />
          {{ texts.takeOffWatchList }}
        </label>
      </fieldset>
      <p v-if="problemText('decision')" class="problem" role="alert" data-testid="problem-decision">{{ problemText('decision') }}</p>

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
