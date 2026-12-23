// Draws an Angular component of the module into the shadow root of its host element, as the
// module's own mount does: one zoneless Angular application for all parts of the module, and a
// host element for the component inside the shadow root. A module with a style of its own gets it
// in front.
//
// The application of the parts is not the application of the dev shell. An application remembers every
// place it has written styles to and writes each style into all of them, so the parts would get the
// styles of the dev shell and of Angular Material otherwise.
//
// Angular writes the styles of a component into the shadow root that holds its host element. It does
// so from version 22 on. Older versions write them into the <head> of the page, and the part would
// show without them, so this package takes no older Angular.
import { createComponent, type ApplicationRef, type ComponentRef, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import type { BcElementProps } from '@acme/bc-module-kit';
import type { PartRenderer } from './generated/shared';

interface DrawnComponent {
  component?: ComponentRef<unknown>;
  props: BcElementProps;
  isRemoved: boolean;
}

let applicationOfTheParts: Promise<ApplicationRef> | undefined;

function theApplicationOfTheParts() {
  applicationOfTheParts ??= createApplication();
  return applicationOfTheParts;
}

export function createAngularRenderer(): PartRenderer<Type<unknown>> {
  return {
    mount(shadowRoot, component, props, style) {
      if (style !== '') {
        const styleElement = document.createElement('style');
        styleElement.textContent = style;
        shadowRoot.append(styleElement);
      }
      const hostElement = document.createElement('div');
      shadowRoot.append(hostElement);
      const drawn: DrawnComponent = { props, isRemoved: false };
      void theApplicationOfTheParts().then((applicationRef) => {
        if (drawn.isRemoved) return;
        drawn.component = createComponent(component, { environmentInjector: applicationRef.injector, hostElement });
        drawn.component.setInput('props', drawn.props);
        applicationRef.attachView(drawn.component.hostView);
        // Draw at once, so the part shows no empty text first.
        drawn.component.changeDetectorRef.detectChanges();
      });
      return drawn;
    },
    update(drawn, props) {
      const state = drawn as DrawnComponent;
      state.props = props;
      state.component?.setInput('props', props);
    },
    unmount(drawn) {
      const state = drawn as DrawnComponent;
      state.isRemoved = true;
      state.component?.destroy();
    },
  };
}
