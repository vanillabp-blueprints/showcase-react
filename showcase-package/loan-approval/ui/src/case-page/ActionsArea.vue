<!-- The area 'actions': the actions on the whole case. It tells the area 'information' when the case changed. -->
<script setup lang="ts">
import { computed, toRef } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { caseTextsOf } from '@shared';
import CaseActions from './CaseActions.vue';
import { CASE_CHANGED, useCase } from './use-case.ts';

const props = defineProps<{ workflow?: BcElementProps['workflow']; language?: string; showNotification: BcElementProps['showNotification'] }>();
const texts = computed(() => caseTextsOf(props.language));
const { loaded, reload } = useCase(toRef(props, 'workflow'));

// A refusal means the case moved on meanwhile, so the details are stale as well.
function changed() {
  reload();
  // No such area in this cockpit means nobody to tell.
  props.workflow?.sendTo('information', CASE_CHANGED).catch(() => {});
  props.workflow?.sendTo('body', CASE_CHANGED).catch(() => {});
}
</script>

<template>
  <CaseActions v-if="loaded" :loaded="loaded" :texts="texts" :language="props.language" :show-notification="props.showNotification" @changed="changed" @refused="changed" />
</template>
