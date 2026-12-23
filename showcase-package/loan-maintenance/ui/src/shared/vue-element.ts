// Makes a Vue component a web component with its own shadow DOM. defineBcElement of the module kit
// does the work: it creates the shadow root, hands the component the properties the cockpit sets,
// and turns calls like showNotification() into DOM events the cockpit answers. So the module
// needs no wrapper of its own for the cockpit's functions.
//
// Each web component gets a small Vue application of its own. It draws the component with the
// properties of the cockpit as props. When the cockpit sets a property, the props change, and Vue
// draws again. The dev shell hands its components the same props, so a component needs no
// knowledge of where it runs.

import { createApp, h, shallowRef, type App, type Component, type ShallowRef } from 'vue';
import { defineBcElement, type BcElementProps } from '@acme/bc-module-kit';
import { STYLE } from './style.ts';

interface Mounted {
  app: App;
  props: ShallowRef<BcElementProps>;
}

/** Defines the web component `name`, which draws `component` in its shadow root. */
export function defineVueElement(name: string, component: Component) {
  const mounted = new WeakMap<ShadowRoot, Mounted>();
  defineBcElement(name, {
    mount: (shadowRoot, props) => {
      const style = document.createElement('style');
      style.textContent = STYLE;
      const host = document.createElement('div');
      // The cockpit may move the web component, which unmounts and mounts it again in the same
      // shadow root. Replacing the children removes the style and the host of the mount before.
      shadowRoot.replaceChildren(style, host);
      const state = shallowRef(props);
      const app = createApp({ render: () => h(component, state.value) });
      app.mount(host);
      mounted.set(shadowRoot, { app, props: state });
    },
    update: (shadowRoot, props) => {
      const state = mounted.get(shadowRoot);
      if (state) state.props.value = props;
    },
    unmount: (shadowRoot) => {
      mounted.get(shadowRoot)?.app.unmount();
      mounted.delete(shadowRoot);
    },
  });
}
