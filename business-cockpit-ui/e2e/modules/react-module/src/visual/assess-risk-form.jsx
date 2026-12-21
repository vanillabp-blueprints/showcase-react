// The form of the user task "assess risk", in three areas. The body tells the actions whether the
// form is complete, with a message between the areas of the page.
import { useEffect, useState } from 'react';
import { names, PROCESS, secondOpinionDialog, TASK } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

// The form asks a colleague for a second opinion in a dialog of the module, and tells the user
// what the colleague answered with a toast of the cockpit.
function Form({ userTask, area, sendTo, openDialog, showNotification }) {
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

function Information({ userTask, area }) {
  return (
    <p data-testid="information" data-area={area}>
      Case {userTask?.workflowId}
    </p>
  );
}

function Actions({ receiveMessage, area }) {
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

defineReactElement(names.userTask(PROCESS, TASK, 'form'), Form);
defineReactElement(names.userTask(PROCESS, TASK, 'information'), Information);
defineReactElement(names.userTask(PROCESS, TASK, 'actions'), Actions);
