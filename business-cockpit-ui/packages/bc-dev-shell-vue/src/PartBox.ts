// The box of one area with one part of the module in it, a `section` as in the cockpit. The dev
// shell puts the host element into the box itself, so Vue never touches what the part draws.
import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type Component, type PropType } from 'vue';
import { VAlert } from 'vuetify/components';
import type { DevShell, DrawnPart, PartPlace, PartProperties } from './generated/shared';

export const PartBox = defineComponent({
  name: 'PartBox',
  props: {
    shell: { type: Object as PropType<DevShell<Component>>, required: true },
    name: { type: String, required: true },
    properties: { type: Object as PropType<PartProperties>, required: true },
    place: { type: Object as PropType<PartPlace>, required: true },
  },
  setup(props) {
    const box = ref<HTMLElement>();
    const note = ref<string>();
    let drawn: DrawnPart | undefined;
    const draw = () => {
      drawn?.remove();
      drawn = undefined;
      const result = props.shell.drawPart(box.value!, props.name, props.properties, props.place);
      if (typeof result === 'string') {
        note.value = result;
      } else {
        note.value = undefined;
        drawn = result;
      }
    };
    onMounted(draw);
    // The part is drawn once per name and place; a change of the data updates its properties.
    watch(() => [props.name, props.place], draw);
    watch(
      () => props.properties,
      (properties) => drawn?.update(properties),
    );
    onBeforeUnmount(() => drawn?.remove());
    // The note stands in place of the host element, so Vue and the dev shell never fill the box
    // at the same time.
    return () =>
      h('section', { ref: box, 'data-bc-area': props.place.area, 'data-dev-shell-part': props.name }, [
        note.value ? h(VAlert, { type: 'error', 'data-testid': 'dev-shell-note' }, () => note.value) : null,
      ]);
  },
});
