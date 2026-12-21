// The form of the user task "assess risk", in three areas. The body tells the actions whether the
// form is complete, with a message between the areas of the page.
import { useEffect, useState } from 'react';
import { names, PROCESS, TASK } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

function Form({ userTask, area, sendTo }) {
  return (
    <form data-testid="form" data-area={area}>
      <h2 data-testid="task-title">{userTask?.title?.en}</h2>
      <button type="button" data-testid="complete" onClick={() => sendTo('actions', { complete: true })}>
        Complete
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
