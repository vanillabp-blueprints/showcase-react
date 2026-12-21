// The address of a user task or a case, built from its `uiUri` by one rule, whatever its
// `uiUriType`. A whole address stays as it is. Every other value is a path of the workflow module,
// which the cockpit serves below the web path of the module.

const wholeAddress = /^https?:\/\//;

export interface RowWithAnAddress {
  workflowModuleId: string;
  uiUri: string;
}

export function createAddresses(modulePath: (moduleId: string) => string) {
  return {
    addressOf({ workflowModuleId, uiUri }: RowWithAnAddress) {
      if (wholeAddress.test(uiUri)) {
        return uiUri;
      }
      // The web path of a module ends with a slash, so a path with a slash of its own loses it.
      return `${modulePath(workflowModuleId)}${uiUri.replace(/^\//, '')}`;
    },
  };
}
