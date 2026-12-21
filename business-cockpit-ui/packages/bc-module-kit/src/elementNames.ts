// Every web component of every module lives in the one customElements registry of the page. So a
// name is the prefix of the module, the build id and a short name:
//   taxi-ride-mvaro4w0-taxi-ride--assess-risk--form
import type { ElementNames } from '@acme/bc-types';

/** The words of an id, lower case, with one hyphen between two of them. */
function wordsOf(id: string): string {
  return id
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Turns a module id into the prefix of its web components: `TaxiRide` gives `taxi-ride`,
 * `loan_approval.2` gives `loan-approval-2` and `4711` gives `wm-4711`.
 */
export function elementPrefix(workflowModuleId: string): string {
  const prefix = wordsOf(String(workflowModuleId));
  return /^[a-z]/.test(prefix) ? prefix : `wm-${prefix}`.replace(/-+$/, '');
}

const aSegment = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A BPMN id as one segment of a short name: `assessRisk` gives `assess-risk`. */
function segmentOf(bpmnId: string, whatItIs: string): string {
  const segment = wordsOf(String(bpmnId)).replace(/-+/g, '-');
  if (!aSegment.test(segment)) {
    throw new TypeError(`The ${whatItIs} '${bpmnId}' has neither a letter nor a digit, so it gives no part of a name.`);
  }
  return segment;
}

function alreadyASegment(value: string, whatItIs: string): string {
  if (!aSegment.test(value)) {
    throw new TypeError(
      `The ${whatItIs} '${value}' is no segment: lower case letters and digits, with one hyphen between two words, and no '--'.`,
    );
  }
  return value;
}

/** The functions which build the whole names of the web components of one build of a module. */
export function createElementNames(workflowModuleId: string, buildId: string): Readonly<ElementNames> {
  const start = `${elementPrefix(workflowModuleId)}-${alreadyASegment(buildId, 'build id')}`;
  return Object.freeze({
    workflow: (bpmnProcessId: string, part: string) =>
      `${start}-${segmentOf(bpmnProcessId, 'BPMN process id')}--${alreadyASegment(part, 'part')}`,
    userTask: (bpmnProcessId: string, taskDefinition: string, part: string) =>
      `${start}-${segmentOf(bpmnProcessId, 'BPMN process id')}--${segmentOf(taskDefinition, 'task definition')}--${alreadyASegment(part, 'part')}`,
    custom: (shortName: string) => `${start}-${alreadyASegment(shortName, 'custom short name')}`,
  });
}
