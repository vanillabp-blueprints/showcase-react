import { Box, type SxProps } from '@mui/material';
import { useEffect, useRef } from 'react';
import type { DrawnPart, ModuleHost } from '@acme/bc-module-host';
import { useModuleHost } from './moduleHost';

/** Lets the module host draw parts into the container; undefined when no module has a part here. */
export type ShowParts = (moduleHost: ModuleHost, container: HTMLElement) => Promise<DrawnPart | DrawnPart[] | undefined>;

const eachPartOf = (drawn: DrawnPart | DrawnPart[] | undefined) => (drawn === undefined ? [] : Array.isArray(drawn) ? drawn : [drawn]);

// A place in a React screen where the module host draws the web components of a module. React
// renders no children into it, so the elements of the host and the tree of React never mix.
// When the place leaves the screen, or what it shows changes, the drawn parts are removed.
export function ModulePart({ show, label, testId, sx }: { show: ShowParts; label: string; testId: string; sx?: SxProps }) {
  const moduleHost = useModuleHost();
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isLeft = false;
    let drawn: DrawnPart[] = [];
    show(moduleHost, container.current!)
      .then((parts) => {
        drawn = eachPartOf(parts);
        // The screen was left while the parts were still loading.
        if (isLeft) drawn.forEach((part) => part.remove());
      })
      .catch((error: unknown) => console.error(`A part of a workflow module could not be shown in ${label}.`, error));
    return () => {
      isLeft = true;
      drawn.forEach((part) => part.remove());
    };
  }, [moduleHost, show, label]);

  return <Box ref={container} data-testid={testId} aria-label={label} sx={sx} />;
}
