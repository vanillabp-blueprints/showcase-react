// The components of the user task "assess risk", one per area. The body tells the actions whether
// the form is complete, with a message between the areas of the page. The file exports components
// only, so the dev server swaps them while the developer types.
import { useEffect, useState } from 'react';
import { secondOpinionDialog } from '../element-names.js';

// The form asks a colleague for a second opinion in a dialog of the module, and tells the user
// what the colleague answered with a toast of the cockpit.
export function AssessRiskForm({ userTask, area, sendTo, openDialog, showNotification }) {
  const [opinion, setOpinion] = useState();
  const askForASecondOpinion = async () => {
    const answer = await openDialog(secondOpinionDialog, { question: `Is the risk of ${userTask?.title?.en} fine?` });
    setOpinion(answer?.agreed === undefined ? 'none' : answer.agreed ? 'agreed' : 'disagreed');
    if (answer?.agreed) await showNotification({ level: 'success', text: 'Your colleague agrees.' });
  };
  return (
    <form data-testid="form" data-area={area}>
      <h2 data-testid="task-title">{userTask?.title?.en}</h2>
      <button type="button" data-testid="complete" onClick={() => sendTo('actions', { complete: true })}>
        Complete
      </button>
      <button type="button" data-testid="second-opinion" onClick={askForASecondOpinion}>
        Ask for a second opinion
      </button>
      <output data-testid="opinion">{opinion}</output>
      <button type="button" data-testid="open-case" onClick={() => userTask.navigateToWorkflow()}>
        Open the case
      </button>
    </form>
  );
}

export function AssessRiskInformation({ userTask, area }) {
  return (
    <p data-testid="information" data-area={area}>
      Case {userTask?.workflowId}
    </p>
  );
}

export function AssessRiskActions({ receiveMessage, area }) {
  const [isComplete, setComplete] = useState(false);
  useEffect(() => {
    const subscription = receiveMessage((message) => setComplete(Boolean(message?.complete)));
    return () => void subscription.unsubscribe().catch(() => undefined);
    // One subscription for the life of the web component; a new render keeps it.
  }, []);
  return (
    <button type="button" data-testid="approve" data-area={area} disabled={!isComplete}>
      Approve
    </button>
  );
}
