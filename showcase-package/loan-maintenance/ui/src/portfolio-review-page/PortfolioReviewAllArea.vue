<!-- The area 'all': everything in one web component. The page has no actions, and the details say so. -->
<script setup lang="ts">
import { computed, toRef } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { portfolioReviewTextsOf } from '@shared';
import PortfolioReviewDetails from './PortfolioReviewDetails.vue';
import { usePortfolioReview } from './use-portfolio-review.ts';

const props = defineProps<{ workflow?: BcElementProps['workflow']; language?: string }>();
const texts = computed(() => portfolioReviewTextsOf(props.language));
const workflow = toRef(props, 'workflow');
const { loaded, problem } = usePortfolioReview(workflow);
</script>

<template>
  <p v-if="problem" class="problem" role="alert" :data-testid="`review-problem-${problem}`">{{ texts[problem] }}</p>
  <PortfolioReviewDetails v-if="loaded" :loaded="loaded" :texts="texts" :language="props.language ?? 'en'" :ended-at="workflow?.endedAt" />
  <p v-else-if="!problem" class="hint">{{ texts.loading }}</p>
</template>
