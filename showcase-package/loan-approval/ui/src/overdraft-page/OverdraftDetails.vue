<!--
  The data of the overdraft request, as the module gives them: who, which account, the limit asked
  for and the limit granted. A case which ended shows when it ended, and its status is the final
  one. The page has no actions.
-->
<script setup lang="ts">
import { computed } from 'vue';
import type { OverdraftRequestCase } from '@gui-client';
import type { OverdraftTexts } from '@shared';

const props = defineProps<{ loaded: OverdraftRequestCase; texts: OverdraftTexts; language: string; endedAt?: string }>();

const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));
const text = (value: { en: string; de: string }) => (props.language === 'de' ? value.de : value.en);
const money = (value: number) => new Intl.NumberFormat(locale.value, { style: 'currency', currency: 'EUR' }).format(value);
const moment = (value: string | Date) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const has = (value: unknown) => value !== undefined && value !== null;
</script>

<template>
  <section data-testid="overdraft-details">
    <h2>{{ texts.details }}</h2>
    <dl>
      <dt>{{ texts.overdraftRequest }}</dt>
      <dd data-testid="overdraft-number">{{ loaded.overdraftRequestNumber }}</dd>
      <dt>{{ texts.customer }}</dt>
      <dd data-testid="overdraft-customer">{{ loaded.customerName }}</dd>
      <dt>{{ texts.customerNumber }}</dt>
      <dd data-testid="overdraft-customer-number">{{ loaded.customerNumber }}</dd>
      <dt>{{ texts.currentAccount }}</dt>
      <dd data-testid="overdraft-current-account">{{ loaded.currentAccount }}</dd>
      <dt>{{ texts.requestedLimit }}</dt>
      <dd data-testid="overdraft-requested-limit">{{ money(loaded.requestedLimit) }}</dd>
      <dt>{{ texts.creditScore }}</dt>
      <dd data-testid="overdraft-credit-score">{{ has(loaded.creditScore) ? loaded.creditScore : texts.none }}</dd>
      <dt>{{ texts.grantedLimit }}</dt>
      <dd data-testid="overdraft-granted-limit">{{ has(loaded.grantedLimit) ? money(loaded.grantedLimit as number) : endedAt ? texts.noLimit : texts.none }}</dd>
      <dt>{{ endedAt ? texts.finalStatus : texts.status }}</dt>
      <dd data-testid="overdraft-status">{{ text(loaded.status) }}</dd>
      <template v-if="endedAt">
        <dt>{{ texts.endedAt }}</dt>
        <dd data-testid="overdraft-ended-at">{{ moment(endedAt) }}</dd>
      </template>
    </dl>
    <p class="hint" data-testid="overdraft-no-actions">{{ texts.noActions }}</p>
  </section>
</template>
