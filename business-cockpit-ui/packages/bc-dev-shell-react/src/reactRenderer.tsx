// Draws a React component of the module into the shadow root of its host element, as the module's
// own mount does: the module's style first, then a box for the React root.
import type { ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { BcElementProps } from '@acme/bc-module-kit';
import type { PartRenderer } from './generated/shared';

interface DrawnComponent {
  root: Root;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Component: ComponentType<any>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const reactRenderer: PartRenderer<ComponentType<any>> = {
  mount(shadowRoot, Component, props: BcElementProps, style) {
    const styleElement = document.createElement('style');
    styleElement.textContent = style;
    const place = document.createElement('div');
    shadowRoot.append(styleElement, place);
    const root = createRoot(place);
    root.render(<Component {...props} />);
    return { root, Component } satisfies DrawnComponent;
  },
  update(drawn, props) {
    const { root, Component } = drawn as DrawnComponent;
    root.render(<Component {...props} />);
  },
  unmount(drawn) {
    // The host element leaves the page while the dev shell's own React root commits. A root
    // cannot be unmounted during the render of another one, so it goes right after it.
    queueMicrotask(() => (drawn as DrawnComponent).root.unmount());
  },
};
