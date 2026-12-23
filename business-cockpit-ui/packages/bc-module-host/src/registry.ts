// The registry holds the modules the user may see. It asks the cockpit once for the list, and asks
// again for one module only when a row names a module that registered after the page loaded.
import { elementPrefix } from '@acme/bc-module-kit';

/** A module as GET /workflow-module lists it. A module without uri has nothing to load. */
export interface WorkflowModule {
  id: string;
  version?: string | number;
  uri?: string;
}

export interface RegistrySources {
  /** All modules the user may see. */
  loadModules: () => WorkflowModule[] | Promise<WorkflowModule[]>;
  /** One module; undefined when the user may not see it or it does not exist. */
  loadModule: (moduleId: string) => WorkflowModule | undefined | Promise<WorkflowModule | undefined>;
}

export interface Registry {
  modules(): Promise<WorkflowModule[]>;
  get(moduleId: string): Promise<WorkflowModule | undefined>;
}

/**
 * Two module ids can give the same prefix of their web components, for example TaxiRide and
 * taxi-ride. Their names clash unless both carry a build id, so the author of a module is warned.
 */
function warnAboutSharedPrefixes(modules: Iterable<WorkflowModule>, logger: Pick<Console, 'warn'>) {
  const idsOfPrefix = new Map<string, string[]>();
  for (const { id } of modules) {
    idsOfPrefix.set(elementPrefix(id), [...(idsOfPrefix.get(elementPrefix(id)) ?? []), id]);
  }
  for (const [prefix, ids] of idsOfPrefix) {
    if (ids.length > 1) {
      logger.warn(`The workflow modules ${ids.join(' and ')} have the same prefix '${prefix}' for their web components. Their names clash unless each carries a build id.`);
    }
  }
}

export function createRegistry({ loadModules, loadModule }: RegistrySources, logger: Pick<Console, 'warn'> = console): Registry {
  let modulesById: Promise<Map<string, WorkflowModule>> | undefined;
  const askedOneByOne = new Map<string, Promise<WorkflowModule | undefined>>();

  const allModules = () => {
    modulesById ??= Promise.resolve(loadModules()).then((modules) => {
      warnAboutSharedPrefixes(modules, logger);
      return new Map(modules.map((module) => [module.id, module]));
    });
    // A failed list is asked again next time instead of staying failed for the whole session.
    modulesById.catch(() => (modulesById = undefined));
    return modulesById;
  };

  return {
    modules: async () => [...(await allModules()).values()],
    get: async (moduleId) => {
      const modules = await allModules();
      const known = modules.get(moduleId);
      if (known) {
        return known;
      }
      if (!askedOneByOne.has(moduleId)) {
        askedOneByOne.set(
          moduleId,
          Promise.resolve(loadModule(moduleId)).then((module) => {
            if (module) {
              modules.set(module.id, module);
              // Only the prefix of the new module is checked, so an earlier warning is not repeated.
              warnAboutSharedPrefixes([...modules.values()].filter(({ id }) => elementPrefix(id) === elementPrefix(module.id)), logger);
            }
            return module;
          }),
        );
      }
      return askedOneByOne.get(moduleId);
    },
  };
}

/** Reads the registry from the GUI API of the cockpit. */
export function registrySourcesOfTheGuiApi(guiApiBasePath: string, fetchFunction: typeof fetch): RegistrySources {
  const asJson = async (response: Response) => {
    if (!response.ok) {
      throw new Error(`The GUI API answered ${response.status} for ${response.url}.`);
    }
    return response.json();
  };
  return {
    loadModules: async () => ((await asJson(await fetchFunction(`${guiApiBasePath}/workflow-module`))) as { modules: WorkflowModule[] }).modules ?? [],
    loadModule: async (moduleId) => {
      const response = await fetchFunction(`${guiApiBasePath}/workflow-module/${encodeURIComponent(moduleId)}`);
      return response.status === 404 ? undefined : ((await asJson(response)) as WorkflowModule);
    },
  };
}
