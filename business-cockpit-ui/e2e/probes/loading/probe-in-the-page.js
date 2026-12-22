// Runs in every page of the measurement before the cockpit starts. It notes the moment a form of the
// blueprint shows the data it asked its backend for, and the moment the list shows the column of
// the module. It looks every 4 ms in the document and in every shadow root.
//
// It also lets the test move the clock of Date.now() forward. The loader of the cockpit reads the
// manifest of a module again only after MANIFEST_RECHECK_MS (60 s), and the test does not wait that
// long for the step "a new build without a reload".
(() => {
  const realNow = Date.now.bind(Date);
  Date.now = () => realNow() + (window.dateShiftOfTheProbe ?? 0);
  performance.setResourceTimingBufferSize(10_000);

  const shadowRoots = new Set();
  const attachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function attachAndRemember(init) {
    const root = attachShadow.call(this, init);
    shadowRoots.add(root);
    return root;
  };

  const appearances = [];
  const seen = new WeakSet();
  const waiters = [];
  const watched = '[data-testid$="-loan-request"], td[data-column="module:details.riskAssessment"]';

  function lookInto(root) {
    for (const element of root.querySelectorAll(watched)) {
      if (seen.has(element)) continue;
      const text = element.textContent.trim();
      if (!text) continue;
      seen.add(element);
      appearances.push({
        kind: element.localName === 'td' ? 'column' : 'form',
        text,
        elementName: element.getRootNode().host?.localName ?? '',
        at: performance.now(),
      });
    }
  }

  function look() {
    if (document.documentElement) {
      lookInto(document);
      for (const root of shadowRoots) if (root.host.isConnected) lookInto(root);
    }
    for (const waiter of [...waiters]) {
      const found = appearances.find(({ kind, text, at }) => kind === waiter.kind && (waiter.text === undefined || text === waiter.text) && at >= waiter.since);
      if (found) {
        waiters.splice(waiters.indexOf(waiter), 1);
        waiter.resolve(found);
      }
    }
    setTimeout(look, 4);
  }
  look();

  window.probeOfTheLoading = {
    appearances,
    waitFor: (kind, text, since = 0) =>
      new Promise((resolve, reject) => {
        waiters.push({ kind, text, since, resolve });
        setTimeout(() => reject(new Error(`No ${kind} ${text ?? ''} showed within 60 s.`)), 60_000);
      }),
    // The files of the module the page fetched since a moment: requests that went over the line,
    // the bytes, and when the manifest was asked for.
    filesOfTheModule: (since) => {
      const entries = performance
        .getEntriesByType('resource')
        .filter(({ name, startTime }) => name.includes('/wm/loan-approval/') && !name.includes('/api/') && startTime >= since);
      return {
        requests: entries.filter(({ transferSize }) => transferSize > 0).length,
        bytes: entries.reduce((sum, { transferSize }) => sum + transferSize, 0),
        manifestAskedAt: entries.find(({ name }) => name.endsWith('/bc-manifest.json'))?.startTime,
      };
    },
  };
})();
