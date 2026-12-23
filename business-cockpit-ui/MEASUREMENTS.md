# Measurements beyond the checklist

Two experiments the story of this cockpit asks for. They are probes, not features: their code lies
in `e2e/probes/`, and the cockpit in `packages/ui` stays as the skill generated it.

- A. [Cells drawn by a workflow module](#a-cells-drawn-by-a-workflow-module): can a module draw
  the cells of one column of the list, and what does that cost?
- B. [Loading paths](#b-loading-paths): the measurement of "What loading costs" of the skill
  (`references/module-loading.md`), run again in this React cockpit instead of the neutral host.

## Setup

| What                  | Version or value                                                                       |
|-----------------------|----------------------------------------------------------------------------------------|
| Browser               | headless Chromium 161 of Playwright 1.66.1, window 1280 x 720                          |
| Cockpit               | production build of `packages/ui`: React 19.3, MUI 9.6, one script of 242 KB gzipped   |
| Backend               | the simulator of `e2e/simulator`, which passes the user interface on to `vite preview` |
| Modules (B)           | the three cockpit frontend blueprints `cockpit-user-task-frontend` of VanillaBP        |
| Module web server (B) | the official image `nginx:1.30.9-alpine`, with the configuration and the files mounted |
| Slow line (B)         | Chromium network emulation: 10 Mbit/s both ways, 40 ms round trip                      |
| Machine               | development container, 12 shared CPUs, 31 GB memory                                    |

The machine caveat: the container shares its CPUs with other work on the same host, and other
agents ran builds at the same time. So the absolute times are rough. One frame of 261 ms in one run
of part A, which did not come back in the second run, is such a disturbance. Compare the frameworks
and the ways with each other, not with a stop watch.

## A. Cells drawn by a workflow module

The skill does not generate this. Its section "Cells drawn by a workflow module" names the open
question and a direction that might work: one framework runtime per module and many mounts. The
interview answer `Q-CELL-RENDERING` is a wish for later. The probe tries that direction.

### How the probe works

- The list is the real list of the cockpit (`RowList.tsx`), with its window of loaded rows, in a
  production build. The build of the probe (`e2e/probes/cells/cockpit/vite.config.ts`) replaces two
  imports of the list only: its module cell and its module columns. One column more comes in,
  "Risk (drawn by the module)".
- Each test module gets a cell entry, inside the probe (`e2e/probes/cells/modules/`). It exports
  three plain functions: `mount(place, props)`, `update(handle, props)` and `unmount(handle)`. React
  and Vue are built with esbuild, Angular with the Angular CLI, as the test modules build their
  entries. The framework is loaded once per module:
  - React: one `createRoot` per cell.
  - Vue: one `render(h(Cell, props), place)` per cell, not one `createApp`.
  - Angular, zoneless: one `createApplication` per module, one `createComponent` per cell.
- For each visible cell the cockpit makes a `<span>` with an open shadow root, puts a place into it
  and calls `mount`. It calls `update` when the row changes and `unmount` when the row leaves the
  drawn rows. The look comes as one `CSSStyleSheet` per module, adopted into every shadow root.
- A cell shows a traffic light, the business id of its row and a button. A click on the button
  changes the cell and stops there, so the row does not see it.
- The list holds 30,000 open tasks of four simulated modules. In the mixed list the rows of two
  modules get Vue cells and the rows of the other two Angular cells.
- A new build: each cell entry is built twice. The probe switches to build 2 while the list shows,
  and every cell unmounts with the old entry and mounts with the new one. The real cockpit would
  notice the build when it reads the manifest again.

Run it with `npm run probe:cells` (about ten minutes). The results go to
`e2e/probes/results/probe-cells.json`.

### Results

The probe ran twice. The table shows the second run; the first one gave the same picture.
"None" is the cockpit without the drawn column.

| Pair (cockpit + cells)                                    | None    | React + React | React + Vue | React + Angular        | React + Vue and Angular |
|-----------------------------------------------------------|---------|---------------|-------------|------------------------|-------------------------|
| works at all                                              | yes     | yes           | yes         | yes                    | yes                     |
| cell entry, raw / gzip                                    | -       | 225 / 68 KB   | 58 / 23 KB  | 107 / 36 KB            | 165 / 58 KB             |
| first draw of the visible cells, framework loaded and run | -       | 57 ms         | 45 ms       | 40 ms                  | 40 ms                   |
| draw after a scroll of one screen (median of 10)          | 10 ms   | 8 ms          | 7 ms        | 6 ms                   | 8 ms                    |
| frames over 50 ms, 150 turns of the wheel                 | 0       | 0             | 0           | 0 (1 in the first run) | 0                       |
| heap after the list loaded                                | 10.0 MB | 10.9 MB       | 10.5 MB     | 10.8 MB                | 11.0 MB                 |
| heap after all 30,000 rows were drawn once                | 10.9 MB | 12.4 MB       | 11.9 MB     | 12.6 MB                | 13.2 MB                 |
| DOM nodes after that                                      | 708     | 853           | 853         | 866                    | 860                     |
| cells at once: most / at rest                             | -       | 18 / 14       | 18 / 14     | 18 / 14                | 18 / 14                 |
| mounts while all rows were drawn                          | -       | 32,389        | 32,389      | 32,389                 | 32,389                  |
| cells with the data of another row                        | -       | 0             | 0           | 0                      | 0                       |
| click to the frame that shows it (median of 10)           | -       | 12 ms         | 12 ms       | 29 ms                  | 29 ms                   |
| the click opened the task                                 | -       | no            | no          | no                     | no                      |
| new build: all visible cells drawn again                  | -       | 51 ms         | 15 ms       | 32 ms                  | 35 ms                   |
| new build: fetched                                        | -       | 68 KB         | 23 KB       | 36 KB                  | 58 KB                   |
| heap after the new build                                  | -       | 13.5 MB       | 12.7 MB     | 13.6 MB                | 14.4 MB                 |
| state of a clicked cell after the new build               | -       | lost          | lost        | lost                   | lost                    |

The click time runs from the `pointerdown` event to the next frame after the cell changed. The
draw times end in the frame in which every visible row shows its cell. The mixed list clicks Vue
and Angular cells in turn; its median is the Angular one.

### Verdict per pair

| Pair                                  | Verdict           | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
|---------------------------------------|-------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| React cockpit + React cells           | works             | One React root per cell is cheap. 1.5 MB more heap than without the column, after 32,000 mounts. The largest cell entry: React is 68 KB gzipped, as big as the cockpit's own React would be, because nothing is shared.                                                                                                                                                                                                                                               |
| React cockpit + Vue cells             | works             | The cheapest: 23 KB, 1 MB more heap, the fastest new build. A render root per cell and no `createApp` per cell.                                                                                                                                                                                                                                                                                                                                                       |
| React cockpit + Angular cells         | works with limits | It works and scrolls as smoothly as the others. A click shows one or two frames later (29 ms against 12 ms), because zoneless Angular draws in its own scheduled task and not in the event. The first cells wait for `createApplication`, which is a promise. The module has to keep one application for all cells; the cell entry needs the build trick of the test module (an entry point which imports the cell with `import()`) to come out as a file of its own. |
| React cockpit + Vue and Angular cells | works             | Both frameworks side by side in one list, without a fault. The heap holds the sum of both (2.3 MB above no column), the click is as slow as Angular.                                                                                                                                                                                                                                                                                                                  |

What holds for every pair:

- The window of loaded rows decides the cost, not the 30,000 rows. At most 18 cells exist at once,
  14 when the list rests, whatever the length of the list. The cells are mounted and unmounted all
  the time: 32,389 mounts for 30,000 rows drawn once. No pair grew the heap with the mounts.
- A cell keeps no state. When its row leaves the drawn rows, or a new build comes, the cell is
  unmounted and its state is gone. What a cell shows must come from the row or from the module's
  backend.
- The direction of the skill holds in a React cockpit: one framework runtime per module, many
  mounts, each cell in its own shadow root. The probe did not compare Module Federation or native
  federation, and it ran in a React cockpit only.

What the probe left out: the cell entry is not loaded through the module host and the manifest of
the module, but from the folder of the probe. The column comes from the probe and not from the data
entry of a module. Neither changes the cost of drawing.

## B. Loading paths

The measurement of "What loading costs" again, in this cockpit. The workflow module is one of the
three cockpit frontend blueprints of VanillaBP at a time: `cockpit-user-task-frontend` in React
19.3, Vue 3.5 and Angular 22.3, each with the forms "Assess risk" and "Check documents", built with
the build of the blueprint (`npm run build:micro-frontends`, kit `@vanillabp/bc-module-kit` 1.0.0).
They are not the test modules of this repository.

### How the probe works

- nginx serves the build of the blueprint below `/wm/loan-approval/`, with the headers of the
  blueprint's nginx image: the manifest with `no-cache`, every other file as immutable, an `ETag`
  for each. One server per framework without compression, one with gzip. nginx answers the request
  of a form to its own backend with fixed data and passes every other path to the simulator.
- The cockpit itself comes from `vite preview`, compressed in both cases. Only the files of the
  module change between "without" and "with gzip".
- Each framework, line and way of sending ran ten times. The numbers are medians, rounded. 98 % of
  the 960 times lay within 10 % (or 5 ms) of their median.
- A time ends when the form shows the data it asked its backend for, or when the list shows the
  value of the module's column. A probe in the page looks for that every 4 ms.
- "Page" counts from the start of the navigation, so it holds the cockpit itself. "Module part"
  counts from the request of the manifest, which is what the neutral host measured.
- This cockpit opens every task from the list in a tab of its own (`Q-OWN-WINDOW`). So "the first
  form from the list" is a new tab in the same browser, with the HTTP cache of the list. The probe
  opens that tab itself, so the slow line holds from its first request. The steps "in the tab"
  change the route inside one task tab, which the cockpit offers no button for; they show what the
  module costs once a page runs.
- A new build without a reload: nginx serves build 2, and the clock of the page moves past the 60 s
  after which the module host reads a manifest again. Every run drew the forms of the new build.

Run it with `npm run probe:loading` (about seven minutes; `PROBE_RUNS` sets the number of runs).
It needs the blueprints in `.blueprints/` (`sh e2e/running-cockpit/start-blueprints.sh build`) and
Docker. `node e2e/probes/loading/summarize.mjs` prints the tables below from
`e2e/probes/results/probe-loading.json`.

### The first form, opened by its address with an empty cache

| Module  | Transferred, without / with gzip | Local, page / module part | Slow line without gzip, page / module part | Slow line with gzip, page / module part | Heap of the module |
|---------|----------------------------------|---------------------------|--------------------------------------------|-----------------------------------------|--------------------|
| React   | 246 KB / 80 KB                   | 190 / 28 ms               | 1,421 / 867 ms                             | 1,031 / 484 ms                          | 1.1 MB             |
| Vue     | 91 KB / 37 KB                    | 189 / 22 ms               | 1,022 / 474 ms                             | 910 / 361 ms                            | 0.87 MB            |
| Angular | 150 KB / 52 KB                   | 193 / 29 ms               | 1,256 / 711 ms                             | 1,016 / 473 ms                          | 1.2 MB             |

The heap of the module is measured in one page: a task page without a form, then the form.

### The ways, on the slow line with gzip, local in brackets

| Way                                          | React        | Vue          | Angular      | Fetched over the line (React / Vue / Angular) |
|----------------------------------------------|--------------|--------------|--------------|-----------------------------------------------|
| the columns of the list, empty cache (page)  | 876 ms (247) | 877 ms (247) | 868 ms (254) | 2.9 / 2.2 / 2.2 KB in 4 / 3 / 3 requests      |
| the same, module part                        | 343 ms (28)  | 346 ms (31)  | 340 ms (30)  |                                               |
| the first form from the list, new tab (page) | 681 ms (112) | 629 ms (105) | 691 ms (114) | 78 / 36 / 50 KB in 5 requests                 |
| a form of another kind, in the tab           | 151 ms (17)  | 149 ms (18)  | 150 ms (18)  | 0.7 / 0.8 / 0.8 KB, the visual entry          |
| a form of the same kind again, in the tab    | 102 ms (14)  | 102 ms (15)  | 103 ms (15)  | nothing                                       |
| after a reload of the tab (page)             | 419 ms (54)  | 410 ms (57)  | 418 ms (60)  | 0.3 KB, the manifest answered with 304        |
| a new build, without a reload                | 293 ms (17)  | 292 ms (18)  | 445 ms (34)  | 2.9 / 3.0 / 52 KB in 4 / 4 / 6 requests       |
| the next task from the list, new tab (page)  | 462 ms (102) | 447 ms (99)  | 455 ms (104) | 0.3 KB, the manifest answered with 304        |

Without gzip the times of the steps that fetch the framework grow: the first form from the list
takes 816 / 678 / 773 ms, a new build of the Angular blueprint 530 ms. The other steps fetch only
small files and stay within a few milliseconds.

### Compared with the neutral host

The neutral host of the skill measured the module alone, with `@vanillabp/bc-module-host`. The
React cockpit changes the numbers like this:

- **The bytes stay the same.** Every way fetches the same files: 246 / 80 KB for the first React
  form, 2 to 3 KB for the columns, about 1 KB for a form of another kind. The cockpit adds no
  request for a module file and leaves none out.
- **Locally the module part does not change.** 22 to 29 ms from the manifest to the form, against
  25 to 40 ms in the neutral host. The browser spends the rest of the 190 ms on the cockpit itself:
  its script of 800 KB, its requests to the GUI API, its first draw.
- **On the slow line the module part gets slower.** The first form takes 360 to 480 ms with gzip
  from the manifest (neutral: 320 to 370 ms) and 470 to 870 ms without (neutral: 370 to 520 ms).
  The files of the module share the line with the cockpit's own requests to the GUI API, which run
  at the same time.
- **The cockpit adds a round trip in front of every form.** It reads the user task from the GUI
  API before it asks the module for the form, and the form then asks its own backend. So a form of
  the same kind again takes two round trips, 102 ms instead of 50 ms, and a form of another kind
  three, 150 ms instead of 95 ms.
- **The columns come later.** The column of the module shows 340 ms after the manifest was asked
  (neutral: 135 ms). The cockpit asks the data entry for the rows of the first page and draws the
  list once their columns are known, while the line also carries the cockpit's own requests.
- **The cockpit itself is the larger cost on a slow line.** A whole page with the first form takes
  about 1 s with gzip, of which the module is about half. A reload takes 410 to 420 ms (neutral:
  115 to 130 ms): the module costs one manifest check of 0.3 KB in it, about 100 ms, the rest is the
  cockpit.
- **Every task opens a new tab.** With `Q-OWN-WINDOW`, the usual way from the list to a form is a
  new page with a warm cache, not a change of the route: 450 to 460 ms on the slow line, about
  100 ms locally, for every framework. Each tab evaluates the framework of the module again, which
  the HTTP cache does not save. The in-page ways of the neutral host ("a form of another kind", "the
  same again", "a new build without a reload") happen only inside one task tab.
- **A new build: the blueprints changed since the neutral measurement.** The React blueprint now
  keeps the name of its framework chunk from build to build and fetched 2.9 KB (neutral: 79 KB).
  The Angular blueprint now fetched its framework chunk again, 52 KB (neutral: 3 KB): its framework
  chunk imports helpers from `main-<hash>.js`, and that file gets a new name with every build. This
  is a fault of the Angular blueprint's build, not of the cockpit. Vue fetched 3.0 KB, as before.
- **The heap of a module is a little larger.** 0.87 to 1.2 MB per framework for the first form,
  against 0.65 to 1 MB. The cockpit keeps the parts of the page next to it.
- **gzip matters as much as before.** It sends a third of the bytes, and the first form shows
  10 to 45 percent sooner on the slow line. The nginx image of the blueprints compresses now
  (`gzip on`), unlike what the skill says of it.
