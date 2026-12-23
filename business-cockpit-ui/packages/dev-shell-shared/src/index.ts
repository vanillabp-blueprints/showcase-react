// The shared core of the three dev shells. It carries no framework. Each dev shell package copies
// this folder into its `src/generated/shared/` before it builds, next to its generated clients, and
// compiles it into its own `dist`. So the three dev shells answer a part in exactly the same way,
// and each package is still published on its own. The folder is no npm workspace and is never
// published by itself.
export {
  DevShell,
  type ColumnsOfAKind,
  type ColumnsPage,
  type DevShellState,
  type DevShellToast,
  type DevShellDialog,
  type EntryChoice,
  type StartPage,
  type TableOfColumns,
  type WayToAPart,
} from './devShell';
export { titleOfThePage } from './devShellPages';
export type { CellOfAColumn } from './cellText';
export { languagesOfTheCockpit, textOf, translated, type DevShellText } from './texts';
export { pathOf, routeOf, type DevShellRoute } from './routes';
export { partsOfThePage, type PartsOfThePage } from './pageParts';
export type { DevShellOptions, DevShellEntries, DevShellPage, PartRenderer } from './options';
export type { DrawnPart, PartPlace, PartProperties } from './parts';
export type { PageMessages } from './messages';
export { extensionPointsOf, type EntryKind, type ExtensionPoint, type PageOfAnEntry } from './devShell';
export { putTheLayoutIntoThePage } from './layout';
