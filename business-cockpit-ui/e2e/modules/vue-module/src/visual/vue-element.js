// Draws a Vue component into the shadow root of a web component of the module. The component gets
// the properties of the cockpit as one reactive object. The style goes into the shadow root, not
// into the head of the page.
import { createApp, h, shallowReactive } from 'vue';
import { defineBcElement } from '@acme/bc-module-kit';

const style = `:host { display: block; font-family: var(--bc-font-body); color: var(--bc-color-text); }`;

export function defineVueElement(name, render) {
  const apps = new WeakMap();
  defineBcElement(name, {
    mount: (shadowRoot, props) => {
      const styleElement = document.createElement('style');
      styleElement.textContent = style;
      const place = document.createElement('div');
      shadowRoot.append(styleElement, place);
      const state = shallowReactive({ ...props });
      const app = createApp({ render: () => render(h, state) });
      app.mount(place);
      apps.set(shadowRoot, { app, state });
    },
    update: (shadowRoot, props) => Object.assign(apps.get(shadowRoot)?.state ?? {}, props),
    unmount: (shadowRoot) => {
      apps.get(shadowRoot)?.app.unmount();
      apps.delete(shadowRoot);
      shadowRoot.replaceChildren();
    },
  });
}
