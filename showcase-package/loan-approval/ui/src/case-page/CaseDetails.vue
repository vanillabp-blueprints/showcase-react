<!--
  The data of the loan request, as the module gives them: who, how much, where it stands. What
  happens later is there once it is known: score, risk class, risk assessment, approval, partner
  bank answers, rate and instalment, signing, the loan account. A case which ended shows when it
  ended, and its status is the final one.
-->
<script setup lang="ts">
import { computed } from 'vue';
import type { CaseDocument, LoanRequestCase, PartnerAnswerRow } from '@gui-client';
import type { CaseTexts } from '@shared';

const props = defineProps<{ loaded: LoanRequestCase; texts: CaseTexts; language: string; endedAt?: string }>();

const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));
const text = (value: { en: string; de: string }) => (props.language === 'de' ? value.de : value.en);
/** What the check decided about a document, with the reason and the note of a rejection. */
const resultOf = (document: CaseDocument) => {
  if (!document.decision) return props.texts.notChecked;
  if (document.decision === 'ACCEPT') return props.texts.accepted;
  const reason = document.reason ? props.texts.reasons[document.reason] ?? document.reason : '';
  return [props.texts.rejected, reason, document.note].filter(Boolean).join(', ');
};
const money = (value: number) => `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} EUR`;
const percent = (value: number) => `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} %`;
const day = (value: string) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(`${value}T12:00:00`));
const moment = (value: string | Date) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const has = (value: unknown) => value !== undefined && value !== null && value !== '';
/** What a partner bank did, in one short text. */
const partnerResult = (answer: PartnerAnswerRow) => {
  if (answer.status === 'OFFERED') {
    const margin = has(answer.fundingMarginPercent) ? `, ${props.texts.margin} ${percent(answer.fundingMarginPercent as number)}` : '';
    const until = answer.validUntil ? `, ${props.texts.validUntil} ${day(answer.validUntil)}` : '';
    return `${props.texts.partnerStatus.OFFERED}${has(answer.shareAmount) ? `: ${money(answer.shareAmount as number)}` : ''}${margin}${until}`;
  }
  if (answer.status === 'REFUSED') return [props.texts.partnerStatus.REFUSED, answer.refusalReason].filter(Boolean).join(': ');
  return props.texts.partnerStatus[answer.status];
};
const amount = computed(() => `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(props.loaded.amount)} EUR`);
const promisedAnswerDate = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(`${props.loaded.promisedAnswerDate}T12:00:00`)));
</script>

<template>
  <section data-testid="case-details">
    <h2>{{ texts.details }}</h2>
    <dl>
      <dt>{{ texts.loanRequest }}</dt>
      <dd data-testid="case-number">{{ loaded.loanRequestNumber }}</dd>
      <dt>{{ texts.customer }}</dt>
      <dd data-testid="case-customer">{{ loaded.customerName }}</dd>
      <dt>{{ texts.customerNumber }}</dt>
      <dd data-testid="case-customer-number">{{ loaded.customerNumber }}</dd>
      <dt>{{ texts.phone }}</dt>
      <dd data-testid="case-phone">{{ loaded.customerPhone }}</dd>
      <dt>{{ texts.advisor }}</dt>
      <dd data-testid="case-advisor">{{ loaded.advisor }}</dd>
      <dt>{{ texts.amount }}</dt>
      <dd data-testid="case-amount">{{ amount }}</dd>
      <dt>{{ texts.term }}</dt>
      <dd data-testid="case-term">{{ loaded.termMonths }} {{ texts.months }}</dd>
      <dt>{{ texts.purpose }}</dt>
      <dd data-testid="case-purpose">{{ loaded.purpose }}</dd>
      <dt>{{ endedAt ? texts.finalStatus : texts.status }}</dt>
      <dd data-testid="case-status">{{ text(loaded.status) }}</dd>
      <template v-if="endedAt">
        <dt>{{ texts.endedAt }}</dt>
        <dd data-testid="case-ended-at">{{ moment(endedAt) }}</dd>
      </template>
      <dt>{{ texts.promisedAnswerDate }}</dt>
      <dd data-testid="case-promised-answer-date">{{ promisedAnswerDate }}</dd>
      <template v-if="loaded.creditScore !== undefined && loaded.creditScore !== null">
        <dt>{{ texts.creditScore }}</dt>
        <dd data-testid="case-credit-score">{{ loaded.creditScore }}</dd>
      </template>
      <template v-if="loaded.riskClass">
        <dt>{{ texts.riskClass }}</dt>
        <dd data-testid="case-risk-class">{{ text(loaded.riskClass) }}</dd>
      </template>
      <template v-if="has(loaded.interestRatePercent)">
        <dt>{{ texts.interestRate }}</dt>
        <dd data-testid="case-interest-rate">{{ percent(loaded.interestRatePercent as number) }}</dd>
      </template>
      <template v-if="has(loaded.monthlyInstalment)">
        <dt>{{ texts.monthlyInstalment }}</dt>
        <dd data-testid="case-instalment">{{ money(loaded.monthlyInstalment as number) }}</dd>
      </template>
      <template v-if="loaded.signedOn">
        <dt>{{ texts.signedOn }}</dt>
        <dd data-testid="case-signed-on">{{ day(loaded.signedOn) }}</dd>
      </template>
      <template v-if="loaded.withdrawalPeriodEndsAt">
        <dt>{{ texts.withdrawalPeriodEndsAt }}</dt>
        <dd data-testid="case-withdrawal-period-end">{{ moment(loaded.withdrawalPeriodEndsAt) }}</dd>
      </template>
      <template v-if="loaded.loanAccountNumber">
        <dt>{{ texts.loanAccountNumber }}</dt>
        <dd data-testid="case-loan-account">{{ loaded.loanAccountNumber }}</dd>
      </template>
      <template v-if="loaded.paidOutAt">
        <dt>{{ texts.paidOutAt }}</dt>
        <dd data-testid="case-paid-out-at">{{ moment(loaded.paidOutAt) }}</dd>
      </template>
    </dl>
    <template v-if="loaded.riskAssessment">
      <h3>{{ texts.riskAssessment }}</h3>
      <dl data-testid="case-risk-assessment">
        <dt>{{ texts.decidedBy }}</dt>
        <dd data-testid="case-assessed-by">{{ loaded.riskAssessment.assessedBy }}</dd>
        <dt>{{ texts.recommendation }}</dt>
        <dd data-testid="case-recommendation">{{ texts.decisions[loaded.riskAssessment.recommendation] }}</dd>
        <template v-if="loaded.riskAssessment.collateral">
          <dt>{{ texts.collateral }}</dt>
          <dd data-testid="case-collateral">{{ loaded.riskAssessment.collateral }}</dd>
        </template>
        <template v-if="loaded.riskAssessment.comment">
          <dt>{{ texts.comment }}</dt>
          <dd data-testid="case-assessment-comment">{{ loaded.riskAssessment.comment }}</dd>
        </template>
      </dl>
    </template>
    <template v-if="loaded.approval">
      <h3>{{ texts.approval }}</h3>
      <dl data-testid="case-approval">
        <dt>{{ texts.decidedBy }}</dt>
        <dd data-testid="case-decided-by">{{ loaded.approval.decidedBy }}</dd>
        <dt>{{ texts.decision }}</dt>
        <dd data-testid="case-decision">{{ texts.decisions[loaded.approval.decision] }}</dd>
        <template v-if="loaded.approval.reason">
          <dt>{{ texts.reason }}</dt>
          <dd data-testid="case-approval-reason">{{ loaded.approval.reason }}</dd>
        </template>
      </dl>
    </template>
    <template v-if="loaded.partnerAnswers.length">
      <h3>{{ texts.partnerBanks }}</h3>
      <table data-testid="case-partner-answers">
        <thead>
          <tr><th>{{ texts.partnerBank }}</th><th>{{ texts.result }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="answer in loaded.partnerAnswers" :key="answer.partnerBankId" data-testid="case-partner-answer" :data-chosen="answer.chosen">
            <td>{{ answer.partnerBankId }}<template v-if="answer.chosen"> ({{ texts.chosen }})</template></td>
            <td data-testid="case-partner-result">{{ partnerResult(answer) }}</td>
          </tr>
        </tbody>
      </table>
    </template>
    <h3>{{ texts.documents }}</h3>
    <table v-if="loaded.documents.length" data-testid="case-documents">
      <thead>
        <tr><th>{{ texts.documentType }}</th><th>{{ texts.archiveReference }}</th><th>{{ texts.result }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="document in loaded.documents" :key="document.archiveReference" data-testid="case-document">
          <td>{{ texts.documentTypes[document.documentType] ?? document.documentType }}</td>
          <td>{{ document.archiveReference }}</td>
          <td data-testid="case-document-result">{{ resultOf(document) }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
