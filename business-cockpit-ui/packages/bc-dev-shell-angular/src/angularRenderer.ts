// Draws an Angular component of the module into the shadow root of its host element, as the
// module's own mount does: a host element for the component, so Angular writes the styles of the
// component into the shadow root. A module with a style of its own gets it in front.
import { createComponent, type ApplicationRef, type ComponentRef, type Type } from '@angular/core';
import type { PartRenderer } from './generated/shared';

export function createAngularRenderer(applicationRef: ApplicationRef): PartRenderer<Type<unknown>> {
  return {
    mount(shadowRoot, component, props, style) {
      if (style !== '') {
        const styleElement = document.createElement('style');
        styleElement.textContent = style;
        shadowRoot.append(styleElement);
      }
      const hostElement = document.createElement('div');
      shadowRoot.append(hostElement);
      const drawn = createComponent(component, { environmentInjector: applicationRef.injector, hostElement });
      drawn.setInput('props', props);
      applicationRef.attachView(drawn.hostView);
      // Draw at once, so the part shows no empty text first.
      drawn.changeDetectorRef.detectChanges();
      return drawn;
    },
    update(drawn, props) {
      (drawn as ComponentRef<unknown>).setInput('props', props);
    },
    unmount(drawn) {
      (drawn as ComponentRef<unknown>).destroy();
    },
  };
}
