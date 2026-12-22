// The probe of the cells drawn by a workflow module. It is an experiment, not a test of the cockpit.
// For each way of drawing the probe column (none, React, Vue, Angular, Vue and Angular side by side)
// it opens the list "All tasks" with 30,000 open tasks and writes down:
//
// - whether every visible cell is drawn, with the content of its own row, and errors on the console,
// - the time until the visible cells show, the first time (with loading the framework) and after a
//   scroll of one screen inside the loaded rows,
// - the frames over 50 ms while the mouse wheel scrolls,
// - the heap after the list loaded and after every one of the 30,000 rows was drawn once,
// - how many cells exist at once,
// - the time from a click in a cell to the next frame that shows the change,
// - what a new build of the cell entry costs.
//
// The values go to the console and into e2e/probes/results/probe-cells.json.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from '../../fixtures/login.ts';
import { listGrid, memoryAfterGarbageCollection, oneMegabyte, turnTheWheel, waitUntilEveryRowHasItsData } from '../../fixtures/lists.ts';
import { forgetAllUserTasksAndCases, reportBulkData } from '../../fixtures/reports.ts';

const openTasks = 30_000;
const modes = ['none', 'react', 'vue', 'angular', 'mixed'] as const;
type Mode = (typeof modes)[number];
// Outside test-results/, which Playwright empties at the start of every run.
const resultFile = join(import.meta.dirname, '..', 'results', 'probe-cells.json');

interface ResultOfAMode {
  mode: Mode;
  works: boolean;
  consoleErrors: string[];
  firstDrawMs: number;
  drawAfterOneScreenMs: number;
  longFramesWhileWheeling: number;
  longestFrameMs: number;
  frameGapsOver50ms: number;
  longestFrameGapMs: number;
  wheelTurns: number;
  heapAfterLoadMb: number;
  heapAfterAllRowsMb: number;
  domNodesAfterAllRows: number;
  cellsNow: number;
  mostCellsAtOnce: number;
  mounts: number;
  wrongCellsAfterSweep: number;
  clickToFrameMs: number;
  clickOpenedTheTask: boolean;
  newBuildRedrawMs: number;
  newBuildKilobytes: number;
  heapAfterNewBuildMb: number;
  clickedStateAfterNewBuild: string;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[Math.floor(sorted.length / 2)];
};

const inMegabytes = (bytes: number) => Math.round((bytes / oneMegabyte) * 10) / 10;

// The cells of the drawn column inside the visible part of the list.
async function visibleCellsAreDrawn(page: Page, build?: string) {
  return listGrid(page).evaluate((grid, wantedBuild) => {
    const probe = (window as unknown as { cellProbe?: { waiting: number } }).cellProbe;
    const area = grid.getBoundingClientRect();
    const rows = [...grid.querySelectorAll('tbody tr')].filter((row) => {
      const box = row.getBoundingClientRect();
      return box.bottom > area.top + 40 && box.top < area.bottom - 1;
    });
    if (rows.length === 0 || rows.some((row) => row.hasAttribute('data-placeholder'))) return false;
    if (!probe) return true;
    return (
      probe.waiting === 0 &&
      rows.every((row) => {
        const cell = row.querySelector('[data-probe-cell]')?.shadowRoot?.querySelector('[data-cell-row]');
        return cell !== null && cell !== undefined && (!wantedBuild || cell.getAttribute('data-cell-build') === wantedBuild);
      })
    );
  }, build);
}

async function waitUntilTheVisibleCellsAreDrawn(page: Page, build?: string) {
  await expect.poll(() => visibleCellsAreDrawn(page, build), { timeout: 20_000, intervals: [20] }).toBe(true);
}

// Scrolls by one screen inside the rows already loaded, and measures in the page the time until the
// frame in which every visible row shows its cell.
async function drawAfterOneScreen(page: Page) {
  return listGrid(page).evaluate(async (grid) => {
    const probe = (window as unknown as { cellProbe?: { waiting: number } }).cellProbe;
    const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    const start = performance.now();
    grid.scrollTop += grid.clientHeight - 41;
    for (let frame = 0; frame < 300; frame++) {
      const now = await nextFrame();
      const rows = [...grid.querySelectorAll('tbody tr[data-row-id]')];
      const allThere = rows.length > 0 && (!probe || (probe.waiting === 0 && rows.every((row) => row.querySelector('[data-probe-cell]')?.shadowRoot?.firstElementChild?.firstElementChild)));
      if (allThere) return now - start;
    }
    return Number.NaN;
  });
}

// Every one of the rows is drawn once: the list scrolls one screen at a time and waits each time
// until the rows have their data and their cells.
async function drawEveryRowOnce(page: Page) {
  await listGrid(page).evaluate(async (grid) => {
    const probe = (window as unknown as { cellProbe?: { waiting: number } }).cellProbe;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const step = Math.floor((grid.clientHeight - 41) / 41) * 41;
    const isDrawn = () => {
      const area = grid.getBoundingClientRect();
      const rows = [...grid.querySelectorAll('tbody tr')].filter((row) => {
        const box = row.getBoundingClientRect();
        return box.bottom > area.top + 40 && box.top < area.bottom - 1;
      });
      return rows.length > 0 && !rows.some((row) => row.hasAttribute('data-placeholder')) && (!probe || probe.waiting === 0);
    };
    for (let top = 0; top < grid.scrollHeight; top += step) {
      grid.scrollTop = top;
      await nextFrame();
      await nextFrame();
      const startedAt = performance.now();
      while (!isDrawn() && performance.now() - startedAt < 10_000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
  });
}

// The visible cells that show the data of another row than their own.
async function wrongCells(page: Page) {
  return listGrid(page).evaluate((grid) =>
    [...grid.querySelectorAll('tbody tr[data-row-id]')].filter((row) => {
      const cell = row.querySelector('[data-probe-cell]')?.shadowRoot?.querySelector('[data-cell-row]');
      return cell && cell.getAttribute('data-cell-row') !== row.getAttribute('data-row-id');
    }).length,
  );
}

// A real click with the mouse on the button of a visible cell. The time runs from the pointerdown
// event to the frame after the cell changed its content.
async function clickToFrame(page: Page, rowNumber: number) {
  const button = listGrid(page).locator('tbody tr[data-row-id]').nth(rowNumber).locator('[data-cell-button]');
  await button.evaluate((element) => {
    const watched = window as unknown as { clickTiming: Promise<number> };
    watched.clickTiming = new Promise<number>((resolve) => {
      let pressedAt = 0;
      document.addEventListener('pointerdown', (event) => (pressedAt = event.timeStamp), { capture: true, once: true });
      const observer = new MutationObserver(() => {
        observer.disconnect();
        requestAnimationFrame((frameAt) => resolve(frameAt - pressedAt));
      });
      observer.observe(element.getRootNode(), { subtree: true, childList: true, characterData: true, attributes: true });
    });
  });
  await button.click();
  return page.evaluate(() => (window as unknown as { clickTiming: Promise<number> }).clickTiming);
}

async function countLongFrames(page: Page) {
  await page.evaluate(() => {
    // The long animation frames are those over 50 ms. The gaps between two frames are counted as
    // well, because they also hold the time the browser spent outside a frame.
    const counted = { longFrames: 0, longest: 0, gapsOver50: 0, longestGap: 0 };
    (window as unknown as { framesOfTheProbe: typeof counted }).framesOfTheProbe = counted;
    let lastFrame = performance.now();
    const followTheFrames = (now: number) => {
      const gap = now - lastFrame;
      lastFrame = now;
      counted.longestGap = Math.max(counted.longestGap, gap);
      if (gap > 50) counted.gapsOver50++;
      if (!(window as unknown as { stopCountingFrames?: boolean }).stopCountingFrames) requestAnimationFrame(followTheFrames);
    };
    requestAnimationFrame(followTheFrames);
    new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries()) {
        counted.longest = Math.max(counted.longest, entry.duration);
        if (entry.duration > 50) counted.longFrames++;
      }
    }).observe({ type: 'long-animation-frame', buffered: false });
  });
}

function writeTheResult(result: ResultOfAMode) {
  mkdirSync(join(resultFile, '..'), { recursive: true });
  const earlier = existsSync(resultFile) ? (JSON.parse(readFileSync(resultFile, 'utf8')) as ResultOfAMode[]) : [];
  writeFileSync(resultFile, JSON.stringify([...earlier.filter(({ mode }) => mode !== result.mode), result], null, 2));
}

test.beforeAll(async ({ request }) => {
  await forgetAllUserTasksAndCases(request);
  await reportBulkData(request, openTasks, 0);
});

test.afterAll(async ({ request }) => {
  await forgetAllUserTasksAndCases(request);
});

for (const mode of modes) {
  test(`cells drawn by a module: ${mode}`, async ({ page, loginAs }, testInfo) => {
    const consoleErrors: string[] = [];
    // A 404 of the registry for the simulated modules, which are not registered, comes in every mode.
    // The probe counts only the other errors.
    page.on('console', (message) => message.type() === 'error' && !message.text().startsWith('Failed to load resource') && consoleErrors.push(message.text()));
    page.on('response', (response) => response.url().includes('/probe-cells/') && response.status() >= 400 && consoleErrors.push(`${response.status()} ${response.url()}`));
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    await page.addInitScript((chosen) => {
      localStorage.setItem('probe:cells', chosen);
      performance.setResourceTimingBufferSize(100_000);
    }, mode);
    await loginAs('jane');
    const hasCells = mode !== 'none';

    // 1. The list loads, and the visible cells show.
    await page.goto('/tasks');
    await waitUntilEveryRowHasItsData(page, 20_000);
    await waitUntilTheVisibleCellsAreDrawn(page);
    const firstDrawMs = hasCells
      ? await page.evaluate(() => {
          const probe = (window as unknown as { cellProbe: { lastDrawnAt: number } }).cellProbe;
          const firstCellHost = performance.getEntriesByName('first-cell-asked')[0]?.startTime ?? 0;
          return probe.lastDrawnAt - firstCellHost;
        })
      : 0;
    const afterLoad = await memoryAfterGarbageCollection(page);

    // 2. A scroll of one screen inside the loaded rows, ten times.
    const drawTimes: number[] = [];
    for (let time = 0; time < 10; time++) {
      await waitUntilTheVisibleCellsAreDrawn(page);
      drawTimes.push(await drawAfterOneScreen(page));
    }

    // 3. The mouse wheel, as a user who reads: 150 turns of 15 rows.
    await listGrid(page).evaluate((grid) => (grid.scrollTop = 0));
    await waitUntilTheVisibleCellsAreDrawn(page);
    await countLongFrames(page);
    const wheelTurns = 150;
    await turnTheWheel(page, wheelTurns, 15 * 41, 60);
    const frames = await page.evaluate(() => {
      (window as unknown as { stopCountingFrames: boolean }).stopCountingFrames = true;
      return (window as unknown as { framesOfTheProbe: { longFrames: number; longest: number; gapsOver50: number; longestGap: number } }).framesOfTheProbe;
    });

    // 4. Every row drawn once, then the memory.
    await drawEveryRowOnce(page);
    await waitUntilTheVisibleCellsAreDrawn(page);
    const wrongCellsAfterSweep = hasCells ? await wrongCells(page) : 0;
    const afterAllRows = await memoryAfterGarbageCollection(page);
    const counts = hasCells
      ? await page.evaluate(() => {
          const probe = (window as unknown as { cellProbe: { cellsNow: number; mostCellsAtOnce: number; mounts: number } }).cellProbe;
          return { cellsNow: probe.cellsNow, mostCellsAtOnce: probe.mostCellsAtOnce, mounts: probe.mounts };
        })
      : { cellsNow: 0, mostCellsAtOnce: 0, mounts: 0 };

    // 5. Ten clicks in cells. The click must not open the task of the row.
    let clickToFrameMs = 0;
    let clickOpenedTheTask = false;
    let clickedStateAfterNewBuild = '';
    let newBuildRedrawMs = 0;
    let newBuildKilobytes = 0;
    let heapAfterNewBuild = 0;
    if (hasCells) {
      await listGrid(page).evaluate((grid) => (grid.scrollTop = 41 * 200));
      await waitUntilTheVisibleCellsAreDrawn(page);
      const addressBefore = page.url();
      const clickTimes: number[] = [];
      for (let click = 0; click < 10; click++) {
        clickTimes.push(await clickToFrame(page, 2 + click));
      }
      clickToFrameMs = median(clickTimes);
      clickOpenedTheTask = page.url() !== addressBefore;

      // 6. A new build of the cell entry while the list shows.
      const newBuildStartedAt = await page.evaluate(() => {
        performance.clearResourceTimings();
        return performance.now();
      });
      await page.evaluate(() => (window as unknown as { cellProbe: { newBuild: () => Promise<void> } }).cellProbe.newBuild());
      await waitUntilTheVisibleCellsAreDrawn(page, '2');
      newBuildRedrawMs = await page.evaluate(
        (startedAt) => (window as unknown as { cellProbe: { lastDrawnAt: number } }).cellProbe.lastDrawnAt - startedAt,
        newBuildStartedAt,
      );
      newBuildKilobytes = await page.evaluate(
        () =>
          Math.round(
            (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
              .filter((entry) => entry.name.includes('/build-2/'))
              .reduce((sum, entry) => sum + entry.encodedBodySize, 0) / 1024,
          ),
      );
      clickedStateAfterNewBuild = (await listGrid(page).locator('tbody tr[data-row-id]').nth(2).locator('[data-cell-button]').textContent()) ?? '';
      heapAfterNewBuild = (await memoryAfterGarbageCollection(page)).usedHeap;
    }

    const result: ResultOfAMode = {
      mode,
      works: (await visibleCellsAreDrawn(page)) && wrongCellsAfterSweep === 0 && consoleErrors.length === 0,
      consoleErrors,
      firstDrawMs: Math.round(firstDrawMs),
      drawAfterOneScreenMs: Math.round(median(drawTimes)),
      longFramesWhileWheeling: frames.longFrames,
      longestFrameMs: Math.round(frames.longest),
      frameGapsOver50ms: frames.gapsOver50,
      longestFrameGapMs: Math.round(frames.longestGap),
      wheelTurns,
      heapAfterLoadMb: inMegabytes(afterLoad.usedHeap),
      heapAfterAllRowsMb: inMegabytes(afterAllRows.usedHeap),
      domNodesAfterAllRows: afterAllRows.domNodes,
      ...counts,
      wrongCellsAfterSweep,
      clickToFrameMs: Math.round(clickToFrameMs),
      clickOpenedTheTask,
      newBuildRedrawMs: Math.round(newBuildRedrawMs),
      newBuildKilobytes,
      heapAfterNewBuildMb: inMegabytes(heapAfterNewBuild),
      clickedStateAfterNewBuild,
    };
    console.log(JSON.stringify(result));
    writeTheResult(result);
    await testInfo.attach('result', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  });
}
