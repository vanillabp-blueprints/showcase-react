// The simulator starts every run with no user tasks and no cases. A running cockpit keeps the rows
// of earlier runs, and a row of a module an earlier test made up would load files nobody serves. So
// a run against a running cockpit starts with empty lists as well.

import { forgetAllUserTasksAndCasesOfTheRunningCockpit } from '../fixtures/target.ts';

export default function startWithEmptyLists() {
  forgetAllUserTasksAndCasesOfTheRunningCockpit();
}
