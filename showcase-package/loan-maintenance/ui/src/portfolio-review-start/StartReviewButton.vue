<!--
  The button in the header. It opens the dialog in a dialog of the cockpit and waits until the user
  closes it. A dialog closed with "Start" hands over the number of the new review, and the button
  says so in a notification. A dialog closed with "Cancel" hands over nothing.
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { startReviewTextsOf } from '@shared';
import { START_REVIEW, START_REVIEW_ELEMENTS } from '@loan-maintenance';

// The cockpit sets more properties than this component needs. They are not attributes of the button.
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  language?: string;
  openDialog: BcElementProps['openDialog'];
  showNotification: BcElementProps['showNotification'];
}>();

const texts = computed(() => startReviewTextsOf(props.language));
const open = ref(false);

async function startReview() {
  open.value = true;
  try {
    const started = (await props.openDialog({ entry: START_REVIEW, element: START_REVIEW_ELEMENTS.form })) as { reviewNumber?: string } | undefined;
    if (started?.reviewNumber) {
      // A cockpit which cannot show notifications refuses. The case is in the list anyway.
      props.showNotification({ level: 'success', text: `${texts.value.started} ${started.reviewNumber}` }).catch(() => {});
    }
  } finally {
    open.value = false;
  }
}
</script>

<template>
  <button type="button" class="primary" data-testid="start-review" :disabled="open" @click="startReview">{{ texts.startReview }}</button>
</template>
