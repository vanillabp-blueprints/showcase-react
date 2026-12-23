// The box of one area with one part of the module in it, a `section` as in the cockpit. The dev
// shell puts the host element into the box itself, so React never touches what the part draws.
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Alert } from '@mui/material';
import type { DevShell, DrawnPart, PartPlace, PartProperties } from './generated/shared';


interface PartBoxProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  shell: DevShell<ComponentType<any>>;
  name: string;
  properties: PartProperties;
  place: PartPlace;
  className?: string;
}

export function PartBox({ shell, name, properties, place, className }: PartBoxProps) {
  const box = useRef<HTMLElement>(null);
  const drawn = useRef<DrawnPart | undefined>(undefined);
  const [note, setNote] = useState<string>();

  useEffect(() => {
    const result = shell.drawPart(box.current!, name, properties, place);
    if (typeof result === 'string') {
      setNote(result);
      return undefined;
    }
    setNote(undefined);
    drawn.current = result;
    return () => {
      result.remove();
      drawn.current = undefined;
    };
    // The part is drawn once per name and place; a change of the data updates its properties.
  }, [shell, name, place]);

  useEffect(() => {
    drawn.current?.update(properties);
  }, [properties]);

  // The note stands in place of the host element, so React and the dev shell never fill the box
  // at the same time.
  return (
    <section ref={box} className={className} data-bc-area={place.area} data-dev-shell-part={name}>
      {note && (
        <Alert severity="error" data-testid="dev-shell-note">
          {note}
        </Alert>
      )}
    </section>
  );
}
