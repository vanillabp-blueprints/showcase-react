// The cell entry of the React test module: plain mount, update and unmount for one cell. React is
// loaded once per module, and each cell is a small root of it, not an application of its own.
// The click stays inside the cell, so the row of the cockpit does not see it.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { adoptTheLook, cellStyle, lightOf, sheetOf } from '../cell-look.js';

// Set by the build, so two builds differ in their content and their file names.
const build = __CELL_BUILD__;
const sheet = sheetOf(cellStyle);

function Cell({ row }) {
  const [isDone, setDone] = useState(false);
  return (
    <span className="cell" data-cell-build={build} data-cell-row={row.id} data-cell-framework="react">
      <span className={`light ${lightOf(row)}`} />
      <span>{row.businessId}</span>
      <button
        type="button"
        className={isDone ? 'done' : undefined}
        data-cell-button
        onClick={(event) => {
          event.stopPropagation();
          setDone((done) => !done);
        }}
      >
        {isDone ? 'done' : 'OK'}
      </button>
    </span>
  );
}

export function mount(place, props) {
  adoptTheLook(place, sheet);
  const root = createRoot(place);
  root.render(<Cell {...props} />);
  return root;
}

export function update(root, props) {
  root.render(<Cell {...props} />);
}

export function unmount(root) {
  root.unmount();
}
