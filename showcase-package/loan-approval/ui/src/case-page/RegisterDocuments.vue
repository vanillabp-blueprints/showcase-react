<!--
  The action "Register missing documents": one row per document the customer handed in after the
  bank asked for them, with its type and its reference in the document archive. The module checks
  everything again and answers 409 if the case does not wait for documents any more. A refusal is
  shown as text and the case is loaded again, because it may have moved on meanwhile.
-->
<script setup lang="ts">
import { ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type DocumentType } from '@gui-client';
import type { CaseTexts } from '@shared';

const props = defineProps<{
  loanRequestNumber: string;
  texts: CaseTexts;
  showNotification: BcElementProps['showNotification'];
}>();
const emit = defineEmits<{ registered: []; refused: []; cancel: [] }>();

type Row = { documentType: DocumentType | ''; archiveReference: string };
type Wrong = 'MISSING' | 'INCOMPLETE' | 'DUPLICATE';
type Failure = 'notAllowed' | 'notWaiting' | 'notFound' | 'failed';

const types: DocumentType[] = ['IDENTITY_DOCUMENT', 'PROOF_OF_INCOME', 'BANK_STATEMENTS', 'COLLATERAL_DOCUMENT'];
const rows = ref<Row[]>([{ documentType: '', archiveReference: '' }]);
const running = ref(false);
const wrong = ref<Wrong>();
const failure = ref<Failure>();

const failureOf = (error: unknown): Failure => {
  if (!(error instanceof ResponseError)) return 'failed';
  if (error.response.status === 403) return 'notAllowed';
  if (error.response.status === 404) return 'notFound';
  if (error.response.status === 409) return 'notWaiting';
  return 'failed';
};

const addRow = () => rows.value.push({ documentType: '', archiveReference: '' });
const removeRow = (index: number) => rows.value.splice(index, 1);

async function register() {
  running.value = true;
  wrong.value = undefined;
  failure.value = undefined;
  try {
    await loanApproval.registerMissingDocuments({
      loanRequestNumber: props.loanRequestNumber,
      registerDocumentsInput: {
        documents: rows.value.map((row) => ({ documentType: (row.documentType || undefined) as DocumentType, archiveReference: row.archiveReference.trim() })),
      },
    });
    // A cockpit which cannot show notifications refuses. The page says it anyway.
    props.showNotification({ level: 'success', text: props.texts.register.notification }).catch(() => {});
    emit('registered');
  } catch (error) {
    if (error instanceof ResponseError && error.response.status === 400) {
      const problems = (error.body as { problems?: { code: Wrong }[] } | undefined)?.problems;
      wrong.value = problems?.[0]?.code ?? 'MISSING';
    } else {
      failure.value = failureOf(error);
      emit('refused');
    }
  } finally {
    running.value = false;
  }
}
</script>

<template>
  <form data-testid="register-documents-form" @submit.prevent="register">
    <p class="hint">{{ texts.register.hint }}</p>
    <div v-for="(row, index) in rows" :key="index" class="row" data-testid="register-row">
      <label>
        {{ texts.documentType }}
        <select v-model="row.documentType" data-testid="register-type" :disabled="running">
          <option value="">{{ texts.register.chooseType }}</option>
          <option v-for="type in types" :key="type" :value="type">{{ texts.documentTypes[type] }}</option>
        </select>
      </label>
      <label>
        {{ texts.archiveReference }}
        <input v-model="row.archiveReference" data-testid="register-reference" autocomplete="off" :disabled="running" />
      </label>
      <button v-if="rows.length > 1" type="button" data-testid="register-remove" :disabled="running" @click="removeRow(index)">{{ texts.register.removeRow }}</button>
    </div>
    <p v-if="wrong" class="problem" role="alert" data-testid="register-problem">{{ texts.register.problems[wrong] }}</p>
    <div class="buttons">
      <button type="button" data-testid="register-add" :disabled="running" @click="addRow">{{ texts.register.addRow }}</button>
    </div>
    <div class="buttons">
      <button type="button" data-testid="register-cancel" :disabled="running" @click="emit('cancel')">{{ texts.cancel }}</button>
      <button type="submit" class="primary" data-testid="register-submit" :disabled="running">{{ texts.register.submit }}</button>
    </div>
    <p v-if="failure" class="problem" role="alert" :data-testid="`register-failure-${failure}`">{{ texts.register[failure] }}</p>
  </form>
</template>
