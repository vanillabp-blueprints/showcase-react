<!--
  The data of the portfolio review, as the module gives them: how it started, who asked and why,
  when it started, and one row per loan with the old and the new score, whether the loan is at risk,
  and what the analyst decided. A case which ended shows when it ended, and its status is the final
  one. The page has no actions.
-->
<script setup lang="ts">
import { computed } from 'vue';
import type { PortfolioReviewCase } from '@gui-client';
import type { PortfolioReviewTexts } from '@shared';

const props = defineProps<{ loaded: PortfolioReviewCase; texts: PortfolioReviewTexts; language: string; endedAt?: string }>();

const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));
const text = (value: { en: string; de: string }) => (props.language === 'de' ? value.de : value.en);
const moment = (value: string | Date) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const has = (value: unknown) => value !== undefined && value !== null && value !== '';
/** A scheduled review is started by the system: the module names "system" then. */
const requestedBy = computed(() => (props.loaded.requestedBy === 'system' ? props.texts.system : props.loaded.requestedBy));
</script>

<template>
  <section data-testid="review-details">
    <h2>{{ texts.details }}</h2>
    <dl>
      <dt>{{ texts.reviewNumber }}</dt>
      <dd data-testid="review-number">{{ loaded.reviewNumber }}</dd>
      <dt>{{ texts.kind }}</dt>
      <dd data-testid="review-kind">{{ text(loaded.kind) }}</dd>
      <template v-if="has(loaded.requestedBy)">
        <dt>{{ texts.requestedBy }}</dt>
        <dd data-testid="review-requested-by">{{ requestedBy }}</dd>
      </template>
      <template v-if="has(loaded.reason)">
        <dt>{{ texts.reason }}</dt>
        <dd data-testid="review-reason">{{ loaded.reason }}</dd>
      </template>
      <dt>{{ texts.startedAt }}</dt>
      <dd data-testid="review-started-at">{{ moment(loaded.startedAt) }}</dd>
      <dt>{{ endedAt ? texts.finalStatus : texts.status }}</dt>
      <dd data-testid="review-status">{{ text(loaded.status) }}</dd>
      <template v-if="endedAt">
        <dt>{{ texts.endedAt }}</dt>
        <dd data-testid="review-ended-at">{{ moment(endedAt) }}</dd>
      </template>
    </dl>
    <h2>{{ texts.loans }}</h2>
    <p v-if="loaded.loans.length === 0" class="hint" data-testid="review-no-loans">{{ texts.noLoans }}</p>
    <table v-else data-testid="review-loans">
      <thead>
        <tr>
          <th>{{ texts.loanAccountNumber }}</th>
          <th>{{ texts.customer }}</th>
          <th>{{ texts.oldScore }}</th>
          <th>{{ texts.newScore }}</th>
          <th>{{ texts.atRisk }}</th>
          <th>{{ texts.decision }}</th>
          <th>{{ texts.decidedBy }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="loan in loaded.loans" :key="loan.loanAccountNumber" :data-testid="`review-loan-${loan.loanAccountNumber}`">
          <td data-column="account">{{ loan.loanAccountNumber }}</td>
          <td data-column="customer">{{ loan.customerName }}</td>
          <td data-column="old-score">{{ loan.oldScore }}</td>
          <td data-column="new-score">{{ has(loan.newScore) ? loan.newScore : texts.none }}</td>
          <td data-column="at-risk">{{ loan.atRisk ? texts.yes : texts.no }}</td>
          <td data-column="decision">{{ loan.decision ? (texts.decisions[loan.decision] ?? loan.decision) : texts.none }}</td>
          <td data-column="decided-by">{{ loan.decidedBy ?? texts.none }}</td>
        </tr>
      </tbody>
    </table>
    <p class="hint" data-testid="review-no-actions">{{ texts.noActions }}</p>
  </section>
</template>
