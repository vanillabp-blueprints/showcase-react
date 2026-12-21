// The name the task tab looks for when it goes back to the list and has no other way to find it.
export const nameOfTheListTab = 'bc-list';

// Opens a task in a tab of its own (`Q-OWN-WINDOW`), and the list stays in this tab. The name is set
// right before the task tab opens, so it is there whatever happened to this tab before. The tab
// opens without `noopener`, so the task tab has this tab as its opener and finds the way back.
export function openTaskInATabOfItsOwn(taskPath: string) {
  window.name = nameOfTheListTab;
  window.open(taskPath);
}
