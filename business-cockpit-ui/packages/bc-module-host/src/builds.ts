// The loader notices a new build of a module when it reads the manifest again. Parts that are
// drawn once and stay, such as the buttons of the header, listen here and ask their data entry again.
import type { BcManifest } from '@acme/bc-module-kit';

export type NewBuildListener = (moduleId: string, manifest: BcManifest, previous: BcManifest) => void;

export function createBuildListeners() {
  const listeners = new Set<NewBuildListener>();
  return {
    /** Tells every listener that a module has a new build. */
    tell: (moduleId: string, manifest: BcManifest, previous: BcManifest) => listeners.forEach((listener) => listener(moduleId, manifest, previous)),
    /** Listens for new builds of the modules; the answer stops listening. */
    whenANewBuildComes(listener: NewBuildListener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
