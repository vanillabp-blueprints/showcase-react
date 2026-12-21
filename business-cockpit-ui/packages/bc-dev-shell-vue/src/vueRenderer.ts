// Draws a Vue component of the module into the shadow root of its host element, as the module's
// own mount does: the module's style first, then a box for the Vue application of the part.
import { createApp, h, shallowReactive, type App, type Component } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import type { PartRenderer } from './generated/shared';

interface DrawnComponent {
  app: App;
  props: BcElementProps;
}

export const vueRenderer: PartRenderer<Component> = {
  mount(shadowRoot, component, props, style) {
    const styleElement = document.createElement('style');
    styleElement.textContent = style;
    const place = document.createElement('div');
    shadowRoot.append(styleElement, place);
    const reactiveProps = shallowReactive({ ...props });
    const app = createApp({ render: () => h(component, reactiveProps) });
    app.mount(place);
    return { app, props: reactiveProps } satisfies DrawnComponent;
  },
  update(drawn, props) {
    Object.assign((drawn as DrawnComponent).props, props);
  },
  unmount(drawn) {
    (drawn as DrawnComponent).app.unmount();
  },
};
