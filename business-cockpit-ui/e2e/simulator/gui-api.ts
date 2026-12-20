// The GUI API of the simulator, under `/gui/api/v1`, and the same API below
// `/official-api/gui/api/v1` for the dev shells. It answers what the end-to-end tests need.

import type { AppInformation } from './generated/cockpit-gui-api/types.gen.ts';
import type { SimulatorStore } from './store.ts';

export const guiApiBasePath = '/gui/api/v1';
export const officialGuiApiBasePath = '/official-api/gui/api/v1';

export interface GuiApiAnswer {
  status: number;
  json?: unknown;
}

const appInformation: AppInformation = {
  titleShort: 'Cockpit',
  titleLong: 'ACME Business Cockpit',
  version: 'simulator',
};

// Answers a request below the base path of the GUI API, or undefined for a path the simulator
// does not know yet. The server logs such a path, so a missing answer shows at once.
export function answerGuiApiRequest(_store: SimulatorStore, method: string, path: string): GuiApiAnswer | undefined {
  if (method === 'GET' && path === '/app/info') {
    return { status: 200, json: appInformation };
  }
  return undefined;
}
