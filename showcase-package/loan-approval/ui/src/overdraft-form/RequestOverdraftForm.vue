<!--
  The start form "Request an overdraft". "Request" sends what the advisor typed to the module and
  closes the dialog with the number of the new overdraft request. The form checks the values first,
  and shows what is wrong at the field. The module checks them again. A refused or failed request
  keeps the dialog open, so the advisor can correct the values or try again.

  The name of the customer shows as soon as the number is complete, and the form offers the current
  accounts of that customer. Nobody types an IBAN.
-->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type Problem } from '@gui-client';
import { overdraftFormTextsOf } from '@shared';
import { limitOf, overdraftProblemsOf, type OverdraftProblems, type OverdraftValues } from './validate.ts';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  currentUser?: { id?: string };
  closeDialog: BcElementProps['closeDialog'];
}>();

const texts = computed(() => overdraftFormTextsOf(props.language));

const values = reactive<OverdraftValues>({ customerNumber: '', currentAccount: '', requestedLimit: '' });
const problems = ref<OverdraftProblems>({});
const customerName = ref('');
const accounts = ref<string[]>([]);
/** The number the lookup did not find. The form does not send this number. */
const unknownNumber = ref('');
const sending = ref(false);
const failed = ref(false);
const refused = ref(false);

/** The text for a wrong field. A range has its own sentence, because it names the limits. */
const messageOf = (field: keyof OverdraftProblems): string | undefined => {
  const code = problems.value[field];
  if (code === undefined) return undefined;
  if (field === 'requestedLimit' && code === 'OUT_OF_RANGE') return texts.value.limitRange;
  if (field === 'requestedLimit' && code === 'NOT_IN_STEPS') return texts.value.limitSteps;
  return texts.value.problems[code as keyof typeof texts.value.problems] ?? code;
};

// Looks the customer up when the number is complete. A number the advisor changes meanwhile
// makes the answer of the earlier call obsolete, so only the answer for the current number counts.
watch(() => values.customerNumber.trim(), async (number) => {
  customerName.value = '';
  accounts.value = [];
  values.currentAccount = '';
  unknownNumber.value = '';
  if (problems.value.customerNumber === 'UNKNOWN') delete problems.value.customerNumber;
  if (!/^C-[0-9]{6}$/.test(number)) return;
  try {
    const found = await loanApproval.customerOf({ customerNumber: number });
    if (values.customerNumber.trim() !== number) return;
    customerName.value = found.name;
    accounts.value = found.currentAccounts;
    // A customer with one current account needs no choice.
    if (found.currentAccounts.length === 1) values.currentAccount = found.currentAccounts[0];
  } catch (error) {
    if (values.customerNumber.trim() !== number) return;
    if (error instanceof ResponseError && error.response.status === 404) {
      unknownNumber.value = number;
      problems.value = { ...problems.value, customerNumber: 'UNKNOWN' };
    }
  }
});

async function submit() {
  failed.value = false;
  refused.value = false;
  problems.value = overdraftProblemsOf(values);
  if (problems.value.customerNumber === undefined && unknownNumber.value === values.customerNumber.trim()) problems.value.customerNumber = 'UNKNOWN';
  if (Object.keys(problems.value).length > 0) return;
  sending.value = true;
  try {
    const created = await loanApproval.requestOverdraft({
      overdraftRequestInput: {
        requestedBy: props.currentUser?.id ?? '',
        customerNumber: values.customerNumber.trim(),
        currentAccount: values.currentAccount,
        requestedLimit: limitOf(values),
      },
    });
    await props.closeDialog(created);
  } catch (error) {
    sending.value = false;
    if (error instanceof ResponseError && error.response.status === 400) {
      refused.value = true;
      const answered = (error.body as { problems?: Problem[] } | undefined)?.problems ?? [];
      problems.value = Object.fromEntries(answered.map((problem) => [problem.field, problem.code]));
    } else {
      failed.value = true;
    }
  }
}
</script>

<template>
  <form data-testid="overdraft-form" novalidate @submit.prevent="submit">
    <h2>{{ texts.title }}</h2>

    <label>
      {{ texts.customerNumber }}
      <input v-model="values.customerNumber" data-testid="overdraft-customer-number" autocomplete="off" :aria-invalid="problems.customerNumber !== undefined" />
      <span class="hint">{{ texts.customerNumberHint }}</span>
      <span v-if="customerName" class="hint" data-testid="overdraft-customer-name">{{ customerName }}</span>
      <span v-if="messageOf('customerNumber')" class="problem" data-testid="problem-overdraft-customerNumber">{{ messageOf('customerNumber') }}</span>
    </label>

    <label>
      {{ texts.currentAccount }}
      <select v-model="values.currentAccount" data-testid="overdraft-current-account" :disabled="accounts.length === 0" :aria-invalid="problems.currentAccount !== undefined">
        <option value="" disabled></option>
        <option v-for="account in accounts" :key="account" :value="account">{{ account }}</option>
      </select>
      <span class="hint">{{ texts.currentAccountHint }}</span>
      <span v-if="messageOf('currentAccount')" class="problem" data-testid="problem-overdraft-currentAccount">{{ messageOf('currentAccount') }}</span>
    </label>

    <label>
      {{ texts.requestedLimit }}
      <input v-model="values.requestedLimit" data-testid="overdraft-requested-limit" inputmode="numeric" autocomplete="off" :aria-invalid="problems.requestedLimit !== undefined" />
      <span class="hint">{{ texts.requestedLimitHint }}</span>
      <span v-if="messageOf('requestedLimit')" class="problem" data-testid="problem-overdraft-requestedLimit">{{ messageOf('requestedLimit') }}</span>
    </label>

    <p v-if="refused" class="problem" role="alert" data-testid="overdraft-form-refused">{{ texts.refusedByModule }}</p>
    <p v-if="failed" class="problem" role="alert" data-testid="overdraft-form-failed">{{ texts.failed }}</p>

    <div class="buttons">
      <button type="button" data-testid="overdraft-cancel" :disabled="sending" @click="props.closeDialog()">{{ texts.cancel }}</button>
      <button type="submit" class="primary" data-testid="overdraft-request" :disabled="sending">{{ sending ? texts.sending : texts.request }}</button>
    </div>
  </form>
</template>
