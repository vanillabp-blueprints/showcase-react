// The barrier of the cockpit over the areas of a page (`Q-CLAIM` hard, or a suspended task). It lets
// the user read the content and scroll each area, but nothing reaches the form.
//
// In each area, a layer as high as the whole content lies above the web component. It sits inside
// the scroll container of the area, so the mouse wheel and touch still scroll the area, but a click
// lands on the layer. The layer stops the mouse, not the keyboard, so the web component also gets
// `inert`: it and its shadow root then take no focus, no click and no key press. The area itself is
// the cockpit's own box and stays scrollable. The frame of the page gives the layer its place and
// look, see `frameOfThePageAreas`.

/** Lays the barrier over every area in the container. The answer takes it away again. */
export function layTheBarrier(container: HTMLElement) {
  const layers: HTMLElement[] = [];
  const partsUnderTheBarrier: HTMLElement[] = [];
  for (const area of container.querySelectorAll<HTMLElement>(':scope > section[data-bc-area]')) {
    for (const part of area.children) {
      if (part instanceof HTMLElement) {
        part.inert = true;
        partsUnderTheBarrier.push(part);
      }
    }
    const layer = document.createElement('div');
    layer.dataset.bcBarrier = '';
    area.append(layer);
    layers.push(layer);
  }
  return () => {
    layers.forEach((layer) => layer.remove());
    partsUnderTheBarrier.forEach((part) => (part.inert = false));
  };
}
