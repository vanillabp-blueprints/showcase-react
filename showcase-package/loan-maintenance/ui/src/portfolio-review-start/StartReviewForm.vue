<!--
  The dialog "Start portfolio review". "Start" sends the reason to the module and closes the dialog
  with the number of the new review. The dialog checks the reason first, and shows what is wrong at
  the field. The module checks it again. A refused or failed request keeps the dialog open, so the
  risk manager can correct the reason or try again. While a requested review runs, the module
  refuses, and the dialog says so.
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanMaintenance, ResponseError, type Problem } from '@gui-client';
import { startReviewTextsOf } from '@shared';
import { REASON_MAXIMUM, reasonProblemOf } from './validate.ts';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  closeDialog: BcElementProps['closeDialog'];
}>();

const texts = computed(() => startReviewTextsOf(props.language));

const reason = ref('');
/** The code of the problem with the reason, from this dialog or from the module. */
const problem = ref<string | undefined>();
const sending = ref(false);
const failed = ref(false);
const refused = ref(false);
const running = ref(false);

const problemText = computed(() => (problem.value === undefined ? undefined : texts.value.problems[problem.value as keyof typeof texts.value.problems] ?? problem.value));

async function submit() {
  failed.value = false;
  refused.value = false;
  running.value = false;
  problem.value = reasonProblemOf(reason.value);
  if (problem.value !== undefined) return;
  sending.value = true;
  try {
    const started = await loanMaintenance.startPortfolioReview({ startPortfolioReviewInput: { reason: reason.value.trim() } });
    await props.closeDialog(started);
  } catch (error) {
    sending.value = false;
    if (error instanceof ResponseError && error.response.status === 409) {
      running.value = true;
    } else if (error instanceof ResponseError && error.response.status === 400) {
      refused.value = true;
      const answered = (error.body as { problems?: Problem[] } | undefined)?.problems ?? [];
      problem.value = answered.find((found) => found.field === 'reason')?.code;
    } else {
      failed.value = true;
    }
  }
}
</script>

<template>
  <form data-testid="start-review-form" novalidate @submit.prevent="submit">
    <h2>{{ texts.title }}</h2>
    <p>{{ texts.intro }}</p>

    <label>
      {{ texts.reason }}
      <textarea v-model="reason" data-testid="review-reason" rows="3" :maxlength="REASON_MAXIMUM + 50" :aria-invalid="problem !== undefined"></textarea>
      <span class="hint">{{ texts.reasonHint }}</span>
      <span class="hint" data-testid="review-reason-count">{{ reason.trim().length }} / {{ REASON_MAXIMUM }}</span>
      <span v-if="problemText" class="problem" data-testid="problem-review-reason">{{ problemText }}</span>
    </label>

    <p v-if="running" class="problem" role="alert" data-testid="review-running">{{ texts.running }}</p>
    <p v-if="refused" class="problem" role="alert" data-testid="review-refused">{{ texts.refusedByModule }}</p>
    <p v-if="failed" class="problem" role="alert" data-testid="review-failed">{{ texts.failed }}</p>

    <div class="buttons">
      <button type="button" data-testid="review-cancel" :disabled="sending" @click="props.closeDialog()">{{ texts.cancel }}</button>
      <button type="submit" class="primary" data-testid="review-start" :disabled="sending">{{ sending ? texts.sending : texts.start }}</button>
    </div>
  </form>
</template>
