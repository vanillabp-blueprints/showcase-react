import { startNginx, stopNginx } from './nginx-container.ts';

export default function globalSetup() {
  startNginx();
  return () => stopNginx();
}
