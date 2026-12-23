<!--
  The button in the header. It opens the start form in a dialog of the cockpit and waits until the
  user closes it. A form closed with "Request" hands over the number of the new loan request, and
  the button says so in a notification. A form closed with "Cancel" hands over nothing.
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { startFormTextsOf } from '@shared';
import { START_FORM, START_FORM_ELEMENTS } from '@loan-approval';

// The cockpit sets more properties than this component needs. They are not attributes of the button.
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  openDialog: BcElementProps['openDialog'];
  showNotification: BcElementProps['showNotification'];
}>();

const texts = computed(() => startFormTextsOf(props.language));
const open = ref(false);

async function requestLoan() {
  open.value = true;
  try {
    const created = (await props.openDialog({ entry: START_FORM, element: START_FORM_ELEMENTS.form })) as { loanRequestNumber?: string } | undefined;
    if (created?.loanRequestNumber) {
      // A cockpit which cannot show notifications refuses. The case is in the list anyway.
      props.showNotification({ level: 'success', text: `${texts.value.created} ${created.loanRequestNumber}` }).catch(() => {});
    }
  } finally {
    open.value = false;
  }
}
</script>

<template>
  <button type="button" class="primary" data-testid="request-loan" :disabled="open" @click="requestLoan">{{ texts.requestLoan }}</button>
</template>
