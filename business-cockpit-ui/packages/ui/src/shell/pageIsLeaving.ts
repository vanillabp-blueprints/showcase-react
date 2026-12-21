// When the browser leaves the page, for example for a new address typed in, it stops every request
// of the page while the page still runs. A part of a module that was still loading then fails with
// a network error. That is no fault of the module, so the console does not get an error for it.
//
// `beforeunload` is the first sign of leaving. The user may still stay, when the page asks whether
// to drop the input. So the sign holds only for a moment: a page that still runs after it leaves
// nothing, and a failure after that is reported again.
const momentOfLeavingMs = 3000;
let leftAt: number | undefined;

window.addEventListener('beforeunload', () => {
  leftAt = Date.now();
});

export const isThePageLeaving = () => leftAt !== undefined && Date.now() - leftAt < momentOfLeavingMs;
