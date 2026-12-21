// What a workflow module hands over to its dev shell. It is the same for every framework; only the
// type of a component differs.
import type {
  BcElementProps,
  ColumnsOfUserTaskFunction,
  ColumnsOfWorkflowFunction,
  HeaderFunction,
  Translatable,
  UserTaskFormFunction,
  WorkflowPageFunction,
} from '@acme/bc-module-kit';

/** The functions of the module's data entries, imported from their source files. */
export interface DevShellEntries {
  userTaskForm?: UserTaskFormFunction;
  workflowPage?: WorkflowPageFunction;
  header?: HeaderFunction;
  userTaskListColumns?: ColumnsOfUserTaskFunction;
  workflowListColumns?: ColumnsOfWorkflowFunction;
}

/** A page only the dev shell shows, for example one which drives a process to the next user task. */
export interface DevShellPage<Component> {
  id: string;
  title: Translatable;
  component: Component;
}

export interface DevShellOptions<Component> {
  /** The id the module registers with; every name of a web component must start with its prefix. */
  workflowModuleId: string;
  entries: DevShellEntries;
  /** Web component name -> the framework component the dev shell draws for it. */
  componentsByName: Record<string, Component>;
  /** The stylesheet text the module's web components write into their shadow roots. */
  style: string;
  /** The address of the official GUI API of the simulator. */
  guiApiAddress?: string;
  /** The address of the simulator itself, below which it answers `/dev-shell/user/**`. */
  simulatorAddress?: string;
  devShellPages?: DevShellPage<Component>[];
}

/**
 * How a dev shell draws a component of its framework into the shadow root of a host element. It
 * writes the module's style there and draws the component, as the module's own mount does.
 */
export interface PartRenderer<Component> {
  mount(root: ShadowRoot, component: Component, props: BcElementProps, style: string): unknown;
  update(drawn: unknown, props: BcElementProps): void;
  unmount(drawn: unknown): void;
}
