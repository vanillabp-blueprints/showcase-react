<!--
  The reason of a withdrawal, asked for by the action "Withdraw loan request" of the case page and by
  the button "Customer withdraws" of the form "Call customer". The reason is required free text. The
  module checks it again, and it answers 403 to everybody but advisors and team leads and 409 to a
  loan request which is paid out or has ended. A refusal is shown as text and the part which asked
  tells the page, because the case may have moved on meanwhile.
-->
<script setup lang="ts">
import { ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError } from '@gui-client';
import type { WithdrawTexts } from './texts.ts';

const props = defineProps<{
  loanRequestNumber: string;
  texts: WithdrawTexts;
  showNotification: BcElementProps['showNotification'];
}>();
type WithdrawFailure = 'notAllowed' | 'notFound' | 'tooLate' | 'failed';

const emit = defineEmits<{ withdrawn: []; refused: [failure: WithdrawFailure]; cancel: [] }>();

const reason = ref('');
const running = ref(false);
const wrong = ref<'MISSING' | 'TOO_LONG'>();
const failure = ref<WithdrawFailure>();

const failureOf = (error: unknown): WithdrawFailure => {
  if (!(error instanceof ResponseError)) return 'failed';
  if (error.response.status === 403) return 'notAllowed';
  if (error.response.status === 404) return 'notFound';
  if (error.response.status === 409) return 'tooLate';
  return 'failed';
};

async function withdraw() {
  running.value = true;
  wrong.value = undefined;
  failure.value = undefined;
  try {
    await loanApproval.withdrawLoanRequest({ loanRequestNumber: props.loanRequestNumber, withdrawInput: { reason: reason.value } });
    // A cockpit which cannot show notifications refuses. The part says it anyway.
    props.showNotification({ level: 'success', text: props.texts.notification }).catch(() => {});
    emit('withdrawn');
  } catch (error) {
    if (error instanceof ResponseError && error.response.status === 400) {
      const problems = (error.body as { problems?: { code: 'MISSING' | 'TOO_LONG' }[] } | undefined)?.problems;
      wrong.value = problems?.[0]?.code ?? 'MISSING';
    } else {
      failure.value = failureOf(error);
      emit('refused', failure.value);
    }
  } finally {
    running.value = false;
  }
}
</script>

<template>
  <form data-testid="withdraw-form" @submit.prevent="withdraw">
    <p class="hint">{{ texts.hint }}</p>
    <label>
      {{ texts.reason }}
      <textarea v-model="reason" data-testid="withdraw-reason" rows="3" maxlength="1000" :aria-invalid="wrong !== undefined" :disabled="running" />
      <span v-if="wrong" class="problem" role="alert" data-testid="withdraw-problem">{{ texts.problems[wrong] }}</span>
    </label>
    <div class="buttons">
      <button type="button" data-testid="withdraw-cancel" :disabled="running" @click="emit('cancel')">{{ texts.cancel }}</button>
      <button type="submit" class="primary" data-testid="withdraw-submit" :disabled="running">{{ texts.submit }}</button>
    </div>
    <p v-if="failure" class="problem" role="alert" :data-testid="`withdraw-failure-${failure}`">{{ texts[failure] }}</p>
  </form>
</template>
