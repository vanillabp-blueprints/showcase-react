import type { UserTask } from '../api/generated/official-gui-api';

// One value of the information about the open task in the header, as text in the user's language.
export type ValueOfTheTask = (userTask: UserTask, language: string) => string | undefined;

// The information about the open task that the application header shows (`Q-TASK-HEADER-INFO`).
// The interview chose none: the modules show the business id and the case title themselves, in the
// area `information` (`Q-TASK-INFORMATION-AREA`), and the form shows the title.
export const taskHeaderInformation: ValueOfTheTask[] = [];
