// What the areas of the case page share: the loan request from the module API, loaded again when
// the cockpit says the case changed or another area says so.
//
// In a cockpit with areas, 'information' and 'actions' are two web components. They share nothing
// but the messages of the page: when the advisor was changed, 'actions' tells 'information' with
// sendTo(), and it loads the loan request again. The cockpit also sets the property 'workflow'
// again when it learns that the case changed, and that loads it again as well.

import { ref, shallowRef, watch, type Ref } from 'vue';
import type { BcWorkflow } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type LoanRequestCase } from '@gui-client';

/** What the page can say about a call which failed. */
export type CaseProblem = 'notAllowed' | 'notFound' | 'hasEnded' | 'failed';

/** The message one area sends to the other one: the case changed, load it again. */
export const CASE_CHANGED = { caseChanged: true };

export const problemOf = (error: unknown): CaseProblem => {
  if (!(error instanceof ResponseError)) return 'failed';
  if (error.response.status === 403) return 'notAllowed';
  if (error.response.status === 404) return 'notFound';
  if (error.response.status === 409) return 'hasEnded';
  return 'failed';
};

/**
 * The loan request of the case. The business id of the case is the number of the loan request.
 *
 * @param workflow The case the cockpit hands the part.
 * @returns the loan request, the problem if loading failed, `reload` to load it again, and `changes`, a number which grows with every reload so that other parts of the page read again as well
 */
export function useCase(workflow: Ref<BcWorkflow | undefined>) {
  const loaded = shallowRef<LoanRequestCase>();
  const problem = ref<CaseProblem>();
  const changes = ref(0);

  const reload = () => { changes.value += 1; };

  // The cockpit sets 'workflow' again as a new object whenever anything changes, so the watch
  // looks at what tells a change of the case, not at the object.
  watch(() => [workflow.value?.businessId, workflow.value?.updatedAt, workflow.value?.endedAt, changes.value].join('|'), (_, __, onCleanup) => {
    const number = workflow.value?.businessId;
    if (!number) return;
    let current = true;
    onCleanup(() => { current = false; });
    loanApproval.getLoanRequestCase({ loanRequestNumber: String(number) }).then(
      (found) => {
        if (!current) return;
        loaded.value = found;
        problem.value = undefined;
      },
      (error) => { if (current) problem.value = problemOf(error); },
    );
  }, { immediate: true });

  // The subscription belongs to the web component, which stays the same while the cockpit sets
  // 'workflow' again. So it is made once per case.
  watch(() => workflow.value?.id, (_, __, onCleanup) => {
    const subscription = workflow.value?.receiveMessage(() => reload());
    onCleanup(() => subscription?.unsubscribe());
  }, { immediate: true });

  return { loaded, problem, reload, changes };
}
