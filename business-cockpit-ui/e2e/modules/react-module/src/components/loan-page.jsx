// The page of a loan case. The file exports components only, so the dev server swaps them while
// the developer types.
import { useEffect, useState } from 'react';

// The whole page of a loan case, with the open user tasks of the case. The cockpit hands over the
// case with `getUserTasks`, and the page asks for the tasks the current user may work on.
export function LoanPage({ workflow, area }) {
  const [tasks, setTasks] = useState();
  const workflowId = workflow?.id;
  useEffect(() => {
    if (!workflowId) return;
    let isLeft = false;
    workflow.getUserTasks(true, true).then(
      (userTasks) => !isLeft && setTasks(userTasks),
      () => !isLeft && setTasks([]),
    );
    return () => {
      isLeft = true;
    };
    // Each render gets a new wrapper of the same case, so the tasks are asked once per case.
  }, [workflowId]);
  return (
    <article data-testid="case-page" data-area={area}>
      <h2>{workflow?.title?.en}</h2>
      <ul data-testid="tasks-of-the-case" aria-busy={tasks === undefined}>
        {(tasks ?? []).map((userTask) => (
          <li key={userTask.id} data-user-task-id={userTask.id}>
            {userTask.title?.en}
          </li>
        ))}
      </ul>
    </article>
  );
}
