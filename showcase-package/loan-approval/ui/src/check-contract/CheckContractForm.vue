<!--
  The form of the user task "Check contract". The case data the clerk needs is on top, read only:
  the customer, the amount, the term, the interest rate, the monthly instalment, the partner bank
  (if there is one) and the signing date. Below are the two checkboxes, the button "Save" and the
  button "Complete".

  "Save" keeps the checkboxes as a draft with the task: whoever opens the task next sees it, and
  nothing else does. "Complete" needs both checkboxes. The module decides who may work on the task:
  it asks the cockpit who is logged in and answers 403 to everybody but the back office. The form
  shows that as text and does not hide anything on its own.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type CheckContractForm, type Problem } from '@gui-client';
import { checkContractTextsOf } from '@shared';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  userTask?: BcElementProps['userTask'];
  showNotification: BcElementProps['showNotification'];
}>();

type Failure = 'notAllowed' | 'notOpen' | 'failed';

const texts = computed(() => checkContractTextsOf(props.language));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));

const form = ref<CheckContractForm>();
const signatureMatches = ref(false);
const allPagesSigned = ref(false);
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

/** The fields the module names when it refuses the entries (400). */
const wrongFieldsOf = (error: unknown): string[] => {
  const problems = (error instanceof ResponseError ? (error.body as { problems?: Problem[] } | undefined)?.problems : undefined) ?? [];
  return problems.map((problem) => problem.field);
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
    const loaded = await loanApproval.getCheckContractForm({ loanRequestNumber: number, taskId: id });
    if (!current) return;
    form.value = loaded;
    signatureMatches.value = loaded.signatureMatches;
    allPagesSigned.value = loaded.allPagesSigned;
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
const monthlyInstalment = computed(() => money(form.value?.monthlyInstalment));
const interestRate = computed(() => `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(form.value?.interestRatePercent ?? 0)} %`);
const signingDate = computed(() => (form.value ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(form.value.signingDate)) : ''));
// A task which is done, or which the user only reads, shows everything and no working buttons.
const readOnly = computed(() => state.value !== 'open' || form.value === undefined || form.value.readOnly === true);

const input = () => ({ signatureMatches: signatureMatches.value, allPagesSigned: allPagesSigned.value });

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
  if (await run(() => loanApproval.saveCheckContractDraft({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, checkContractInput: input() }))) {
    saved.value = true;
    state.value = 'open';
  }
}

async function complete() {
  if (await run(() => loanApproval.completeCheckContract({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, checkContractInput: input() }))) {
    state.value = 'completed';
    // A cockpit which cannot show notifications refuses. The form says it anyway.
    props.showNotification({ level: 'success', text: texts.value.completedNotification }).catch(() => {});
  }
}
</script>

<template>
  <section data-testid="check-contract">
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
        <dt>{{ texts.interestRate }}</dt>
        <dd data-testid="interest-rate">{{ interestRate }}</dd>
        <dt>{{ texts.monthlyInstalment }}</dt>
        <dd data-testid="monthly-instalment">{{ monthlyInstalment }}</dd>
        <dt>{{ texts.partnerBank }}</dt>
        <dd data-testid="partner-bank">{{ form.partnerBankId ?? texts.noPartnerBank }}</dd>
        <dt>{{ texts.signingDate }}</dt>
        <dd data-testid="signing-date">{{ signingDate }}</dd>
      </dl>

      <fieldset class="check-group">
        <legend>{{ texts.checks }}</legend>
        <label class="check">
          <input v-model="signatureMatches" type="checkbox" data-testid="signature-matches" :disabled="readOnly" />
          {{ texts.signatureMatches }}
        </label>
        <label class="check">
          <input v-model="allPagesSigned" type="checkbox" data-testid="all-pages-signed" :disabled="readOnly" />
          {{ texts.allPagesSigned }}
        </label>
      </fieldset>
      <p v-if="wrongFields.includes('signatureMatches')" class="problem" role="alert" data-testid="problem-signatureMatches">{{ texts.problems.signatureMatches }}</p>
      <p v-if="wrongFields.includes('allPagesSigned')" class="problem" role="alert" data-testid="problem-allPagesSigned">{{ texts.problems.allPagesSigned }}</p>

      <p v-if="state === 'completed'" class="hint" role="status" data-testid="completed">{{ texts.completed }}</p>
      <p v-if="saved" class="hint" role="status" data-testid="saved">{{ texts.saved }}</p>
      <div class="buttons">
        <button type="button" data-testid="save" :disabled="readOnly" @click="save">{{ texts.save }}</button>
        <button type="button" class="primary" data-testid="complete" :disabled="readOnly || !(signatureMatches && allPagesSigned)" @click="complete">{{ texts.complete }}</button>
      </div>
    </template>
    <p v-if="failure" class="problem" role="alert" :data-testid="`problem-${failure}`">{{ texts[failure] }}</p>
  </section>
</template>
