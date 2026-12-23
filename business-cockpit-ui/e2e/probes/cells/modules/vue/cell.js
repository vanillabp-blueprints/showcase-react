// The cell entry of the Vue test module: plain mount, update and unmount for one cell. Vue is loaded
// once per module. A cell is a render root of it (`render` of Vue), not an application of its own
// made with `createApp`. The click stays inside the cell, so the row of the cockpit does not see it.
import { defineComponent, h, ref, render } from 'vue';
import { adoptTheLook, cellStyle, lightOf, sheetOf } from '../cell-look.js';

// Set by the build, so two builds differ in their content and their file names.
const build = __CELL_BUILD__;
const sheet = sheetOf(cellStyle);

const Cell = defineComponent({
  props: { row: { type: Object, required: true } },
  setup(props) {
    const isDone = ref(false);
    return () =>
      h('span', { class: 'cell', 'data-cell-build': build, 'data-cell-row': props.row.id, 'data-cell-framework': 'vue' }, [
        h('span', { class: ['light', lightOf(props.row)] }),
        h('span', props.row.businessId),
        h(
          'button',
          {
            type: 'button',
            class: isDone.value ? 'done' : undefined,
            'data-cell-button': '',
            onClick: (event) => {
              event.stopPropagation();
              isDone.value = !isDone.value;
            },
          },
          isDone.value ? 'done' : 'OK',
        ),
      ]);
  },
});

export function mount(place, props) {
  adoptTheLook(place, sheet);
  render(h(Cell, { row: props.row }), place);
  return place;
}

export function update(place, props) {
  render(h(Cell, { row: props.row }), place);
}

export function unmount(place) {
  render(null, place);
}
