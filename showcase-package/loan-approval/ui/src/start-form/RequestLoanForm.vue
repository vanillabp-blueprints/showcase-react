<!--
  The start form "Request a loan". "Request" sends what the advisor typed to the module and closes
  the dialog with the number of the new loan request. The form checks the values first, and shows
  what is wrong at the field. The module checks them again. A refused or failed request keeps the
  dialog open, so the advisor can correct the values or try again.

  The name of the customer shows as soon as the number is complete, so the advisor sees at once
  whether the number is the right one.
-->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type DocumentType, type Problem } from '@gui-client';
import { startFormTextsOf } from '@shared';
import { amountOf, problemsOf, termOf, type FormValues, type Problems } from './validate.ts';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  currentUser?: { id?: string };
  closeDialog: BcElementProps['closeDialog'];
}>();

const texts = computed(() => startFormTextsOf(props.language));
const documentTypes = Object.keys(texts.value.documentTypes) as DocumentType[];

const values = reactive<FormValues>({
  customerNumber: '',
  amount: '',
  termMonths: '',
  purpose: '',
  documents: [{ documentType: '', archiveReference: '' }],
});
const problems = ref<Problems>({});
const customerName = ref('');
/** The number the lookup did not find. The form does not send this number. */
const unknownNumber = ref('');
const sending = ref(false);
const failed = ref(false);
const refused = ref(false);

const addDocument = () => values.documents.push({ documentType: '', archiveReference: '' });
const removeDocument = (index: number) => values.documents.splice(index, 1);

/** The text for a wrong field. A range has its own sentence, because it names the limits. */
const messageOf = (field: keyof Problems): string | undefined => {
  const code = problems.value[field];
  if (code === undefined) return undefined;
  if (field === 'amount' && code === 'OUT_OF_RANGE') return texts.value.amountRange;
  if (field === 'termMonths' && code === 'OUT_OF_RANGE') return texts.value.termRange;
  if (field === 'documents' && code === 'MISSING') return texts.value.problems.AT_LEAST_ONE;
  return texts.value.problems[code as keyof typeof texts.value.problems] ?? code;
};

// Looks the customer up when the number is complete. A number the advisor changes meanwhile
// makes the answer of the earlier call obsolete, so only the answer for the current number counts.
watch(() => values.customerNumber.trim(), async (number) => {
  customerName.value = '';
  unknownNumber.value = '';
  if (problems.value.customerNumber === 'UNKNOWN') delete problems.value.customerNumber;
  if (!/^C-[0-9]{6}$/.test(number)) return;
  try {
    const found = await loanApproval.customerOf({ customerNumber: number });
    if (values.customerNumber.trim() === number) customerName.value = found.name;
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
  problems.value = problemsOf(values);
  if (problems.value.customerNumber === undefined && unknownNumber.value === values.customerNumber.trim()) problems.value.customerNumber = 'UNKNOWN';
  if (Object.keys(problems.value).length > 0) return;
  sending.value = true;
  try {
    const created = await loanApproval.requestLoan({
      loanRequest: {
        requestedBy: props.currentUser?.id ?? '',
        customerNumber: values.customerNumber.trim(),
        amount: amountOf(values),
        termMonths: termOf(values),
        purpose: values.purpose.trim(),
        documents: values.documents.map((row) => ({ documentType: row.documentType as DocumentType, archiveReference: row.archiveReference.trim() })),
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
  <form data-testid="start-form" novalidate @submit.prevent="submit">
    <h2>{{ texts.title }}</h2>

    <label>
      {{ texts.customerNumber }}
      <input v-model="values.customerNumber" data-testid="customer-number" autocomplete="off" :aria-invalid="problems.customerNumber !== undefined" />
      <span class="hint">{{ texts.customerNumberHint }}</span>
      <span v-if="customerName" class="hint" data-testid="customer-name">{{ customerName }}</span>
      <span v-if="messageOf('customerNumber')" class="problem" data-testid="problem-customerNumber">{{ messageOf('customerNumber') }}</span>
    </label>

    <label>
      {{ texts.amount }}
      <input v-model="values.amount" data-testid="amount" inputmode="decimal" autocomplete="off" :aria-invalid="problems.amount !== undefined" />
      <span class="hint">{{ texts.amountHint }}</span>
      <span v-if="messageOf('amount')" class="problem" data-testid="problem-amount">{{ messageOf('amount') }}</span>
    </label>

    <label>
      {{ texts.termMonths }}
      <input v-model="values.termMonths" data-testid="term-months" inputmode="numeric" autocomplete="off" :aria-invalid="problems.termMonths !== undefined" />
      <span class="hint">{{ texts.termMonthsHint }}</span>
      <span v-if="messageOf('termMonths')" class="problem" data-testid="problem-termMonths">{{ messageOf('termMonths') }}</span>
    </label>

    <label>
      {{ texts.purpose }}
      <textarea v-model="values.purpose" data-testid="purpose" rows="2" :aria-invalid="problems.purpose !== undefined"></textarea>
      <span class="hint">{{ texts.purposeHint }}</span>
      <span v-if="messageOf('purpose')" class="problem" data-testid="problem-purpose">{{ messageOf('purpose') }}</span>
    </label>

    <fieldset>
      <legend>{{ texts.documents }}</legend>
      <div class="rows">
        <div v-for="(row, index) in values.documents" :key="index" class="row" data-testid="document-row">
          <select v-model="row.documentType" :aria-label="texts.documentType" data-testid="document-type">
            <option value="" disabled></option>
            <option v-for="type in documentTypes" :key="type" :value="type">{{ texts.documentTypes[type] }}</option>
          </select>
          <input v-model="row.archiveReference" :aria-label="texts.archiveReference" :placeholder="texts.archiveReference" data-testid="archive-reference" autocomplete="off" />
          <button type="button" data-testid="remove-document" @click="removeDocument(index)">{{ texts.removeDocument }}</button>
        </div>
      </div>
      <span v-if="messageOf('documents')" class="problem" data-testid="problem-documents">{{ messageOf('documents') }}</span>
      <div><button type="button" data-testid="add-document" @click="addDocument">{{ texts.addDocument }}</button></div>
    </fieldset>

    <p v-if="refused" class="problem" role="alert" data-testid="form-refused">{{ texts.refusedByModule }}</p>
    <p v-if="failed" class="problem" role="alert" data-testid="form-failed">{{ texts.failed }}</p>

    <div class="buttons">
      <button type="button" data-testid="cancel" :disabled="sending" @click="props.closeDialog()">{{ texts.cancel }}</button>
      <button type="submit" class="primary" data-testid="request" :disabled="sending">{{ sending ? texts.sending : texts.request }}</button>
    </div>
  </form>
</template>
