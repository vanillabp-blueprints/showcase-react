// The entry point of the Angular CLI. The probe never loads it. The import() makes the CLI write the
// cell entry as a file of its own, the way the test module builds its entries.
export const entries = {
  Cell: () => import('./cell'),
};
