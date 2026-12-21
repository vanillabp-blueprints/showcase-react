// A box of the page with one part of the module in it. The dev shell puts the host element into
// the box itself, so React never touches what the part draws.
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
  const box = useRef<HTMLDivElement>(null);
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

  return (
    <>
      {note && (
        <Alert severity="error" data-testid="dev-shell-note">
          {note}
        </Alert>
      )}
      <div ref={box} className={className} data-dev-shell-part={name} />
    </>
  );
}
