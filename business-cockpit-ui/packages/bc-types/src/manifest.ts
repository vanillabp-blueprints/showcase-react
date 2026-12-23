/** The file at the root of a module's web path that names the files of its entries. */
export const MANIFEST_FILE_NAME = 'bc-manifest.json';
/** The version of the manifest format this cockpit knows. A higher one is refused. */
export const MANIFEST_VERSION = 1;

export interface BcManifest {
  manifestVersion: typeof MANIFEST_VERSION;
  buildVersion?: string;
  buildTimestamp?: string;
  /** Entry name -> file, relative to the manifest. */
  entries: { [entry: string]: string };
}
