<!--
  The button in the header. It opens the start form in a dialog of the cockpit and waits until the
  user closes it. A form closed with "Request" hands over the number of the new overdraft request,
  and the button says so in a notification. A form closed with "Cancel" hands over nothing.
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { overdraftFormTextsOf } from '@shared';
import { OVERDRAFT_FORM, OVERDRAFT_FORM_ELEMENTS } from '@loan-approval';

// The cockpit sets more properties than this component needs. They are not attributes of the button.
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  openDialog: BcElementProps['openDialog'];
  showNotification: BcElementProps['showNotification'];
}>();

const texts = computed(() => overdraftFormTextsOf(props.language));
const open = ref(false);

async function requestOverdraft() {
  open.value = true;
  try {
    const created = (await props.openDialog({ entry: OVERDRAFT_FORM, element: OVERDRAFT_FORM_ELEMENTS.form })) as { overdraftRequestNumber?: string } | undefined;
    if (created?.overdraftRequestNumber) {
      // A cockpit which cannot show notifications refuses. The case is in the list anyway.
      props.showNotification({ level: 'success', text: `${texts.value.created} ${created.overdraftRequestNumber}` }).catch(() => {});
    }
  } finally {
    open.value = false;
  }
}
</script>

<template>
  <button type="button" class="primary" data-testid="request-overdraft" :disabled="open" @click="requestOverdraft">{{ texts.requestOverdraft }}</button>
</template>
