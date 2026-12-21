// The module's side of the event protocol, against a cockpit played by the test. A plain
// EventTarget stands in for the web component, because the protocol needs only its events.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIONS,
  ERROR_CODES,
  MESSAGE_EVENT,
  REQUEST_EVENT,
  RESPONSE_EVENT,
  BcRequestError,
  receiveMessage,
  rejectOpenRequests,
  requestFromCockpit,
  toBcUserTask,
  toBcWorkflow,
} from '@acme/bc-module-kit';

/** A web component whose cockpit answers each request with what `answer` returns. */
function anElementWithACockpit(answer) {
  const element = new EventTarget();
  const requests = [];
  element.addEventListener(REQUEST_EVENT, (event) => {
    requests.push(event.detail);
    const response = answer(event.detail);
    if (response) {
      element.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: { requestId: event.detail.requestId, ...response } }));
    }
  });
  return { element, requests };
}

test('PKG-043 a request resolves with the result of the answer that carries its request id', async () => {
  const { element, requests } = anElementWithACockpit(() => ({ ok: true, result: 42 }));
  assert.equal(await requestFromCockpit(element, 'loans.price', { id: 'x' }), 42);
  assert.deepEqual({ action: requests[0].action, args: requests[0].args }, { action: 'loans.price', args: { id: 'x' } });
  assert.equal(typeof requests[0].requestId, 'string');
});

test('PKG-043 a refused request rejects with a BcRequestError that carries code, status and action', async () => {
  const { element } = anElementWithACockpit(() => ({ ok: false, error: { code: ERROR_CODES.REFUSED, status: 409, message: 'ended' } }));
  const userTask = toBcUserTask(element, { id: '4711' });
  await assert.rejects(userTask.claim(), (error) => {
    assert.ok(error instanceof BcRequestError);
    assert.deepEqual([error.code, error.status, error.action], ['REFUSED', 409, ACTIONS.USER_TASK_CLAIM]);
    return true;
  });
});

test('PKG-043 without an answer a request rejects with TIMEOUT, and with 0 it waits', async () => {
  const { element } = anElementWithACockpit(() => undefined);
  await assert.rejects(requestFromCockpit(element, 'x', {}, 20), { code: 'TIMEOUT' });
  const waiting = requestFromCockpit(element, 'x', {}, 0);
  rejectOpenRequests(element);
  await assert.rejects(waiting, { code: 'DISCONNECTED' });
});

test('PKG-043 the functions of a user task and a case send their actions with the ids', async () => {
  const { element, requests } = anElementWithACockpit(({ action }) =>
    action === ACTIONS.WORKFLOW_GET_USER_TASKS ? { ok: true, result: [{ id: 't1' }] } : { ok: true },
  );
  const userTask = toBcUserTask(element, { id: '4711', title: { en: 'Check' } });
  await userTask.assign('officer');
  assert.deepEqual(requests.at(-1).args, { userTaskId: '4711', userId: 'officer' });
  const workflow = toBcWorkflow(element, { id: 'w1' });
  const [task] = await workflow.getUserTasks(true, false);
  assert.deepEqual(requests.at(-1).args, { workflowId: 'w1', activeOnly: true, limitListAccordingToCurrentUsersPermissions: false });
  assert.equal(typeof task.claim, 'function');
  assert.equal(userTask.title.en, 'Check');
});

test('PKG-043 messages that come before the subscription id are handed over once it is known', async () => {
  let answerTheSubscription;
  const element = new EventTarget();
  element.addEventListener(REQUEST_EVENT, (event) => {
    if (event.detail.action === ACTIONS.PAGE_SUBSCRIBE) {
      answerTheSubscription = () =>
        element.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: { requestId: event.detail.requestId, ok: true, result: { subscriptionId: 's1' } } }));
    }
  });
  const received = [];
  const subscription = receiveMessage(element, (message, from) => received.push([message, from]));
  element.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: { subscriptionId: 's1', from: 'body', message: 1 } }));
  element.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: { subscriptionId: 'other', from: 'body', message: 'not mine' } }));
  answerTheSubscription();
  await subscription.ready;
  element.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: { subscriptionId: 's1', from: 'body', message: 2 } }));
  assert.deepEqual(received, [[1, 'body'], [2, 'body']]);
});
