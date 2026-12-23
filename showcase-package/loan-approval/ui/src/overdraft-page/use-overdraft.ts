// What the areas of the overdraft request page share: the overdraft request from the module API,
// loaded again when the cockpit says the case changed.

import { ref, shallowRef, watch, type Ref } from 'vue';
import type { BcWorkflow } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type OverdraftRequestCase } from '@gui-client';

/** What the page can say about a call which failed. */
export type OverdraftProblem = 'notAllowed' | 'notFound' | 'failed';

export const problemOf = (error: unknown): OverdraftProblem => {
  if (!(error instanceof ResponseError)) return 'failed';
  if (error.response.status === 403) return 'notAllowed';
  return error.response.status === 404 ? 'notFound' : 'failed';
};

/**
 * The overdraft request of the case. The business id of the case is the number of the overdraft request.
 *
 * @param workflow The case the cockpit hands the part.
 * @returns the overdraft request and the problem if loading failed
 */
export function useOverdraft(workflow: Ref<BcWorkflow | undefined>) {
  const loaded = shallowRef<OverdraftRequestCase>();
  const problem = ref<OverdraftProblem>();

  // The cockpit sets 'workflow' again as a new object whenever anything changes, so the watch
  // looks at what tells a change of the case, not at the object.
  watch(() => [workflow.value?.businessId, workflow.value?.updatedAt, workflow.value?.endedAt].join('|'), (_, __, onCleanup) => {
    const number = workflow.value?.businessId;
    if (!number) return;
    let current = true;
    onCleanup(() => { current = false; });
    loanApproval.getOverdraftRequestCase({ overdraftRequestNumber: String(number) }).then(
      (found) => {
        if (!current) return;
        loaded.value = found;
        problem.value = undefined;
      },
      (error) => { if (current) problem.value = problemOf(error); },
    );
  }, { immediate: true });

  return { loaded, problem };
}
