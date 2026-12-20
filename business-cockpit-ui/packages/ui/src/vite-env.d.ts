/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The base path of the GUI API, `/gui/api/v1` when it is not set. */
  readonly VITE_GUI_API_BASE_PATH?: string;
}
