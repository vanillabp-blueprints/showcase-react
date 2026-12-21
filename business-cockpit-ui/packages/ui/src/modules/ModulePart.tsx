import { Box, type SxProps, type Theme } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { showStepByStep, type PartOnThePage, type PartState, type PartToDraw, type PlaceOfAPart } from '@acme/bc-module-host';
import { isThePageLeaving } from '../shell/pageIsLeaving';
import { layTheBarrier } from './barrier';
import { useModuleHost } from './moduleHost';
import { PartStatus } from './PartStatus';

export interface ModulePartProps {
  moduleId: string;
  dataEntry: string;
  /** The arguments of the function of the data entry. Keep the array the same while it does not change. */
  args: unknown[];
  /**
   * Set on every web component, together with the properties of the host. New properties are set on
   * the web components drawn already, without drawing them again, so a form keeps the input.
   */
  properties?: Record<string, unknown>;
  /** Lays the barrier of the cockpit over every area while true, see `layTheBarrier`. */
  hasBarrier?: boolean;
  /** A page gives each web component its area; any other part, such as a button of the header, gets none. */
  place?: PlaceOfAPart;
  partsOf: (answer: unknown) => PartToDraw[];
  label: string;
  testId: string;
  /** What the place says when the module has no part here; nothing when undefined. */
  notMine?: string;
  size?: 'large' | 'small';
  sx?: SxProps<Theme>;
}

const noProperties = {};

// A place in a React screen where the module host draws the web components of one module, step by
// step: ask, load, draw. React renders no children into the container, so the elements of the host
// and the tree of React never mix. The state of the steps shows next to it. When the place leaves
// the screen, or what it shows changes, the drawn parts are removed.
export function ModulePart({ moduleId, dataEntry, args, properties = noProperties, hasBarrier = false, place = 'page', partsOf, label, testId, notMine, size, sx }: ModulePartProps) {
  const moduleHost = useModuleHost();
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<PartState>({ status: 'loading', step: 'ask' });
  const [partOnThePage, setPartOnThePage] = useState<PartOnThePage>();
  // The properties at the moment of drawing. Later ones are set on the drawn parts by the effect below.
  const latestProperties = useRef(properties);
  latestProperties.current = properties;

  useEffect(() => {
    const part = showStepByStep(moduleHost, {
      moduleId,
      dataEntry,
      args,
      properties: latestProperties.current,
      place,
      partsOf,
      container: container.current!,
      onState: (newState) => {
        if (newState.status === 'failed' && !isThePageLeaving()) {
          console.error(`A part of the module ${moduleId} could not be shown in ${label}.`, newState.error);
        }
        setState(newState);
      },
    });
    setPartOnThePage(part);
    return () => part.remove();
  }, [moduleHost, moduleId, dataEntry, args, place, partsOf, label]);

  useEffect(() => {
    partOnThePage?.update(properties);
  }, [partOnThePage, properties]);

  // The areas exist once the parts are shown, and a retry draws them anew.
  const isShown = state.status === 'shown';
  useEffect(() => {
    if (hasBarrier && isShown) return layTheBarrier(container.current!);
  }, [hasBarrier, isShown]);

  return (
    <>
      <Box ref={container} data-testid={testId} aria-label={label} sx={sx} />
      <PartStatus state={state} notMine={notMine} retry={() => partOnThePage?.retry()} testId={`${testId}-status`} size={size} />
    </>
  );
}
