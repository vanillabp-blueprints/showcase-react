// Draws a React component into the shadow root of a web component of the module.
import { createRoot } from 'react-dom/client';
import { defineBcElement } from '@acme/bc-module-kit';

const style = `:host { display: block; font-family: var(--bc-font-body); color: var(--bc-color-text); }
button { font: inherit; border-radius: var(--bc-radius-pill); background: var(--bc-color-primary); color: var(--bc-color-on-primary); }`;

export function defineReactElement(name, Component) {
  const roots = new WeakMap();
  defineBcElement(name, {
    mount: (shadowRoot, props) => {
      const styleElement = document.createElement('style');
      styleElement.textContent = style;
      const place = document.createElement('div');
      shadowRoot.append(styleElement, place);
      const root = createRoot(place);
      roots.set(shadowRoot, root);
      root.render(<Component {...props} />);
    },
    update: (shadowRoot, props) => roots.get(shadowRoot)?.render(<Component {...props} />),
    unmount: (shadowRoot) => {
      roots.get(shadowRoot)?.unmount();
      roots.delete(shadowRoot);
      shadowRoot.replaceChildren();
    },
  });
}
