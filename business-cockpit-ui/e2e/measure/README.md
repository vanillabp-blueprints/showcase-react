# The measurement of the lists

Every list of the cockpit has a measurement that anyone can run again:
`list-measurement.spec.ts`. It fills the simulator with 30,000 open and 30,000 closed tasks of four
simulated workflow modules, opens each list, and goes through these steps:

1. The list has loaded.
2. It scrolls slowly to the end and back up, with the mouse wheel, 15 rows a turn.
3. It drags the scroll bar fast to the end and back up.
4. It jumps to 37 %, 71 % and 12 % of the scroll bar.
5. It opens another screen and comes back to the list, twice.

After each step it forces a garbage collection and writes down:

- the used JavaScript heap,
- the DOM nodes and the event listeners,
- the number of page requests of the step, and which pages they asked for,
- the empty rows (placeholders) in the visible part of the list right away, and 3 seconds later.

The test fails when a value goes above the memory limit of the interview (`Q-MEMORY-LIMIT`,
150 MB), when an empty row is still there after 3 seconds, or when coming back to the list the
second time holds more than 10 % above the first time.

## How to run it

The measurement needs Chromium, because it talks to the Chrome DevTools Protocol. In the folder of
the UI repository:

```bash
npx playwright install chromium
npx playwright test e2e/measure --project chromium
```

Playwright starts the simulator and the dev server itself. The values show as a table on the
console, and each list writes a JSON file below `test-results/`, which the HTML report attaches as
well. One run takes about five minutes, most of it the slow scrolling.

The dev server serves the development build of React, which needs more memory and time than the
production build. So the values are an upper bound of what a user sees.

## When the memory grows

When the heap or the DOM nodes grow with the distance scrolled, take a heap snapshot in the
DevTools of Chromium and look for the shortest path that keeps a detached DOM node alive. That path
names the cause. Two causes seen so far: a component in each row that adds a listener to a global
service and never removes it, and a value that changes while scrolling, such as the offset of the
drawn rows, given to a CSS-in-JS style (`sx` of MUI). Each new value adds a CSS class that stays,
so such a value belongs into the `style` attribute.
