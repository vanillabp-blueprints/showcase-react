// Draws an Angular component of the module into the shadow root of its host element, as the
// module's own mount does: one zoneless Angular application for all parts of the module, and a
// host element for the component inside the shadow root. A module with a style of its own gets it
// in front.
//
// The application of the parts is not the application of the dev shell. Angular writes every style
// it knows into every place it writes styles to, so the parts would get the styles of the dev
// shell and of Angular Material otherwise.
//
// Angular 21 and later write the styles of a component into the shadow root that holds its host
// element by themselves. Angular 20, the Angular of this dev shell, writes them into the <head> of
// the page only: the part would show without its styles. So the renderer tells the application to
// write its styles into each shadow root, and not into the <head>.
import { createComponent, provideZonelessChangeDetection, type ApplicationRef, type ComponentRef, type Type } from '@angular/core';
import { createApplication, ɵSharedStylesHost as SharedStylesHost } from '@angular/platform-browser';
import type { BcElementProps } from '@acme/bc-module-kit';
import type { PartRenderer } from './generated/shared';

interface DrawnComponent {
  component?: ComponentRef<unknown>;
  props: BcElementProps;
  isRemoved: boolean;
  shadowRoot: ShadowRoot;
}

let applicationOfTheParts: Promise<{ applicationRef: ApplicationRef; styles: SharedStylesHost }> | undefined;

function theApplicationOfTheParts() {
  applicationOfTheParts ??= createApplication({ providers: [provideZonelessChangeDetection()] }).then((applicationRef) => {
    const styles = applicationRef.injector.get(SharedStylesHost);
    // No component of this application has drawn yet, so the <head> holds none of its styles.
    styles.removeHost(document.head);
    return { applicationRef, styles };
  });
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
      const drawn: DrawnComponent = { props, isRemoved: false, shadowRoot };
      void theApplicationOfTheParts().then(({ applicationRef, styles }) => {
        if (drawn.isRemoved) return;
        styles.addHost(shadowRoot);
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
      void theApplicationOfTheParts().then(({ styles }) => styles.removeHost(state.shadowRoot));
    },
  };
}
