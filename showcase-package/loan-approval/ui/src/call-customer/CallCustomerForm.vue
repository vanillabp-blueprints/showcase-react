<!--
  The form of the user task "Call customer". The case data the advisor needs for the call is on
  top, read only. Below are the checkbox "Customer agrees to the credit check", the button "Save"
  and the button "Customer confirmed".

  "Save" keeps the checkbox as a draft with the task: whoever opens the task next sees it, and
  nothing else does. "Customer confirmed" completes the task and needs the checkbox. "Not reached"
  keeps the task open: the module counts the attempt and sets the follow-up date, and the form
  shows both. "Customer withdraws" asks for the reason and withdraws the whole loan request, as the
  action on the case page does: the task is closed by the process. The module
  decides who may work on the task: it asks the cockpit who is logged in and answers 403 to
  everybody but an advisor. The form shows that as text and does not hide anything on its own.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type CallCustomerForm } from '@gui-client';
import { callCustomerTextsOf, withdrawTextsOf } from '@shared';
import WithdrawForm from '@shared/WithdrawForm.vue';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  userTask?: BcElementProps['userTask'];
  showNotification: BcElementProps['showNotification'];
}>();

const texts = computed(() => callCustomerTextsOf(props.language));
const withdrawTexts = computed(() => withdrawTextsOf(props.language));
const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));

const form = ref<CallCustomerForm>();
const consent = ref(false);
const state = ref<'loading' | 'open' | 'running' | 'completed' | 'withdrawn'>('loading');
const withdrawing = ref(false);
const problem = ref<'consentMissing' | 'notAllowed' | 'notOpen' | 'failed'>();
const saved = ref(false);
const notReachedDone = ref(false);

/** The business id of the task is the number of the loan request. */
const loanRequestNumber = computed(() => props.userTask?.businessId);
const taskId = computed(() => props.userTask?.id);

const problemOf = (error: unknown): 'consentMissing' | 'notAllowed' | 'notOpen' | 'failed' => {
  if (!(error instanceof ResponseError)) return 'failed';
  if (error.response.status === 400) return 'consentMissing';
  if (error.response.status === 403) return 'notAllowed';
  if (error.response.status === 404) return 'notOpen';
  return 'failed';
};

// The cockpit hands over a new user task object whenever it sets any property, the language for
// example. The ids stay the same then, so only a change of the ids loads the form again.
watch([loanRequestNumber, taskId], async ([number, id], _, onCleanup) => {
  if (!number || !id) return;
  let current = true;
  onCleanup(() => { current = false; });
  state.value = 'loading';
  problem.value = undefined;
  try {
    const loaded = await loanApproval.getCallCustomerForm({ loanRequestNumber: number, taskId: id });
    if (!current) return;
    form.value = loaded;
    consent.value = loaded.creditCheckConsent;
    state.value = 'open';
  } catch (error) {
    if (!current) return;
    problem.value = problemOf(error);
    state.value = 'open';
  }
}, { immediate: true });

const amount = computed(() => `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(form.value?.amount ?? 0)} EUR`);
const promisedAnswerDate = computed(() => (form.value ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(`${form.value.promisedAnswerDate}T12:00:00`)) : ''));
const followUpDate = computed(() => (form.value?.followUpDate ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(form.value.followUpDate)) : ''));
// A task which is done, or which the user only reads, shows everything and no working buttons.
const readOnly = computed(() => state.value !== 'open' || form.value === undefined || form.value.readOnly === true);

async function run(action: () => Promise<unknown>) {
  state.value = 'running';
  problem.value = undefined;
  saved.value = false;
  notReachedDone.value = false;
  try {
    await action();
    return true;
  } catch (error) {
    problem.value = problemOf(error);
    state.value = 'open';
    return false;
  }
}

async function save() {
  const input = { creditCheckConsent: consent.value };
  if (await run(() => loanApproval.saveCallCustomerDraft({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, callCustomerInput: input }))) {
    saved.value = true;
    state.value = 'open';
  }
}

async function notReached() {
  const task = { loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value! };
  if (await run(async () => {
    const again = await loanApproval.customerNotReached(task);
    form.value = { ...form.value!, attempts: again.attempts, followUpDate: again.followUpDate };
  })) {
    notReachedDone.value = true;
    state.value = 'open';
  }
}

function withdrawn() {
  withdrawing.value = false;
  state.value = 'withdrawn';
}

async function confirm() {
  const input = { creditCheckConsent: consent.value };
  if (await run(() => loanApproval.completeCallCustomer({ loanRequestNumber: loanRequestNumber.value!, taskId: taskId.value!, callCustomerInput: input }))) {
    state.value = 'completed';
    // A cockpit which cannot show notifications refuses. The form says it anyway.
    props.showNotification({ level: 'success', text: texts.value.completedNotification }).catch(() => {});
  }
}
</script>

<template>
  <section data-testid="call-customer">
    <p v-if="state === 'loading'" class="hint">{{ texts.loading }}</p>
    <template v-if="form">
      <h2>{{ texts.caseData }}</h2>
      <dl>
        <dt>{{ texts.loanRequest }}</dt>
        <dd data-testid="loan-request">{{ form.loanRequestNumber }}</dd>
        <dt>{{ texts.customer }}</dt>
        <dd data-testid="customer-name">{{ form.customerName }}</dd>
        <dt>{{ texts.phone }}</dt>
        <dd data-testid="customer-phone">{{ form.customerPhone }}</dd>
        <dt>{{ texts.preferredLanguage }}</dt>
        <dd data-testid="customer-language">{{ texts.languages[form.customerPreferredLanguage] ?? form.customerPreferredLanguage }}</dd>
        <dt>{{ texts.amount }}</dt>
        <dd data-testid="amount">{{ amount }}</dd>
        <dt>{{ texts.term }}</dt>
        <dd data-testid="term">{{ form.termMonths }} {{ texts.months }}</dd>
        <dt>{{ texts.purpose }}</dt>
        <dd data-testid="purpose">{{ form.purpose }}</dd>
        <dt>{{ texts.promisedAnswerDate }}</dt>
        <dd data-testid="promised-answer-date">{{ promisedAnswerDate }}</dd>
        <dt>{{ texts.attempts }}</dt>
        <dd data-testid="attempts">{{ form.attempts }}</dd>
        <template v-if="followUpDate">
          <dt>{{ texts.followUpDate }}</dt>
          <dd data-testid="follow-up-date">{{ followUpDate }}</dd>
        </template>
      </dl>

      <label class="check">
        <input v-model="consent" type="checkbox" data-testid="credit-check-consent" :disabled="readOnly" />
        {{ texts.consent }}
      </label>

      <p v-if="state === 'completed'" class="hint" role="status" data-testid="completed">{{ texts.completed }}</p>
      <p v-if="state === 'withdrawn'" class="hint" role="status" data-testid="withdrawn">{{ texts.withdrawnDone }}</p>
      <p v-if="notReachedDone" class="hint" role="status" data-testid="not-reached-done">{{ texts.notReachedDone }}</p>
      <p v-if="saved" class="hint" role="status" data-testid="saved">{{ texts.saved }}</p>
      <div class="buttons">
        <button type="button" data-testid="save" :disabled="readOnly" @click="save">{{ texts.save }}</button>
        <button type="button" data-testid="not-reached" :disabled="readOnly" @click="notReached">{{ texts.notReached }}</button>
        <button type="button" data-testid="withdraws" :disabled="readOnly || withdrawing" @click="withdrawing = true">{{ texts.withdraws }}</button>
        <button type="button" class="primary" data-testid="customer-confirmed" :disabled="readOnly || !consent" @click="confirm">{{ texts.confirmed }}</button>
      </div>
      <WithdrawForm
        v-if="withdrawing && !readOnly"
        :loan-request-number="loanRequestNumber!"
        :texts="withdrawTexts"
        :show-notification="props.showNotification"
        @withdrawn="withdrawn"
        @cancel="withdrawing = false"
      />
    </template>
    <p v-if="problem" class="problem" role="alert" :data-testid="`problem-${problem}`">{{ texts[problem] }}</p>
  </section>
</template>
