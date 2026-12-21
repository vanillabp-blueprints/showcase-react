// Draws an Angular component into the shadow root of a web component of the module. One zoneless
// Angular application serves all components of the module. The host element is in the shadow root
// before createComponent runs, so Angular writes the styles of the component there.
import { createComponent, provideZonelessChangeDetection, type ApplicationRef, type ComponentRef, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { defineBcElement, type BcElementProps } from '@acme/bc-module-kit';

let application: Promise<ApplicationRef> | undefined;
const theApplication = () => (application ??= createApplication({ providers: [provideZonelessChangeDetection()] }));

export function defineAngularElement(name: string, component: Type<{ props: unknown }>) {
  const drawn = new WeakMap<ShadowRoot, { component?: ComponentRef<unknown>; props: BcElementProps; isRemoved?: boolean }>();
  defineBcElement(name, {
    mount: (shadowRoot, props) => {
      const host = document.createElement('div');
      shadowRoot.append(host);
      const state: { component?: ComponentRef<unknown>; props: BcElementProps; isRemoved?: boolean } = { props };
      drawn.set(shadowRoot, state);
      theApplication().then((applicationRef) => {
        if (state.isRemoved) return;
        state.component = createComponent(component, { environmentInjector: applicationRef.injector, hostElement: host });
        state.component.setInput('props', state.props);
        applicationRef.attachView(state.component.hostView);
        // Draw at once, so the part shows no empty text first.
        state.component.changeDetectorRef.detectChanges();
      });
    },
    update: (shadowRoot, props) => {
      const state = drawn.get(shadowRoot);
      if (!state) return;
      state.props = props;
      state.component?.setInput('props', props);
    },
    unmount: (shadowRoot) => {
      const state = drawn.get(shadowRoot);
      if (state) state.isRemoved = true;
      state?.component?.destroy();
      drawn.delete(shadowRoot);
      shadowRoot.replaceChildren();
    },
  });
}
