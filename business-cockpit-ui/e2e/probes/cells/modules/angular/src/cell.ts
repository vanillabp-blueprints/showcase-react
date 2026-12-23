// The cell entry of the Angular test module: plain mount, update and unmount for one cell. One
// zoneless application serves all cells of the module; each cell is a component made with
// createComponent into the place the cockpit gives, not an application of its own.
import { createComponent, provideZonelessChangeDetection, type ApplicationRef, type ComponentRef } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { adoptTheLook, cellStyle, sheetOf } from '../../cell-look.js';
import { CellComponent, type RowOfACell } from './cell.component';

interface CellProps {
  row: RowOfACell;
}

interface DrawnCell {
  place: HTMLElement;
  props: CellProps;
  component?: ComponentRef<CellComponent>;
  isRemoved?: boolean;
}

const sheet = sheetOf(cellStyle);
let application: ApplicationRef | undefined;
const theApplication = createApplication({ providers: [provideZonelessChangeDetection()] }).then((created) => (application = created));

function draw(cell: DrawnCell, applicationRef: ApplicationRef) {
  if (cell.isRemoved) return;
  const host = document.createElement('probe-cell');
  cell.place.append(host);
  cell.component = createComponent(CellComponent, { environmentInjector: applicationRef.injector, hostElement: host });
  cell.component.setInput('row', cell.props.row);
  applicationRef.attachView(cell.component.hostView);
  cell.component.changeDetectorRef.detectChanges();
}

export function mount(place: HTMLElement, props: CellProps): DrawnCell {
  adoptTheLook(place, sheet);
  const cell: DrawnCell = { place, props };
  if (application) {
    draw(cell, application);
  } else {
    theApplication.then((applicationRef) => draw(cell, applicationRef));
  }
  return cell;
}

export function update(cell: DrawnCell, props: CellProps) {
  cell.props = props;
  cell.component?.setInput('row', props.row);
}

export function unmount(cell: DrawnCell) {
  cell.isRemoved = true;
  cell.component?.destroy();
  cell.place.replaceChildren();
}
