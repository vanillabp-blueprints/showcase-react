// Draws a React component into the shadow root of a web component of the module.
import { createRoot } from 'react-dom/client';
import { defineBcElement } from '@acme/bc-module-kit';

const style = `:host { display: block; font-family: var(--bc-font-body); color: var(--bc-color-text); }
button { font: inherit; border-radius: var(--bc-radius-pill); background: var(--bc-color-primary); color: var(--bc-color-on-primary); }`;

// The names of the props the part got, on the web component itself, so a test of the cockpit sees
// which properties and functions the host and the kit handed over.
function showTheNamesOfTheProps(shadowRoot, props) {
  shadowRoot.host.dataset.props = Object.keys(props).filter((name) => props[name] !== undefined).sort().join(' ');
}

export function defineReactElement(name, Component) {
  const roots = new WeakMap();
  defineBcElement(name, {
    mount: (shadowRoot, props) => {
      showTheNamesOfTheProps(shadowRoot, props);
      const styleElement = document.createElement('style');
      styleElement.textContent = style;
      const place = document.createElement('div');
      shadowRoot.append(styleElement, place);
      const root = createRoot(place);
      roots.set(shadowRoot, root);
      root.render(<Component {...props} />);
    },
    update: (shadowRoot, props) => {
      showTheNamesOfTheProps(shadowRoot, props);
      roots.get(shadowRoot)?.render(<Component {...props} />);
    },
    unmount: (shadowRoot) => {
      roots.get(shadowRoot)?.unmount();
      roots.delete(shadowRoot);
      shadowRoot.replaceChildren();
    },
  });
}
