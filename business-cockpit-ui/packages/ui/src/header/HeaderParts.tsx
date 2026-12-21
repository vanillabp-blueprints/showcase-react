import { Box } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { AREA_ALL, HEADER, type BcElementRef } from '@acme/bc-module-kit';
import type { WorkflowModule } from '@acme/bc-module-host';
import type { User } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { ModulePart } from '../modules/ModulePart';
import { useModuleHost } from '../modules/moduleHost';

const buttonsOf = (answer: unknown) =>
  (answer as BcElementRef[]).map((button) => ({ entry: button.entry, areas: { [AREA_ALL]: button.element } }));

// The buttons one module puts into the header. Each module has a place and a state of its own, so a
// module that fails to load does not hold up the buttons of the others. When the loader notices a
// new build of the module, the place asks the module again and draws the buttons of the new build.
function ButtonsOfOneModule({ workflowModule, user }: { workflowModule: WorkflowModule; user: User }) {
  const texts = useTexts();
  const moduleHost = useModuleHost();
  const [buildsSeen, setBuildsSeen] = useState(0);
  const args = useMemo(() => [user], [user]);
  const properties = useMemo(() => ({ workflowModule, currentUser: user }), [workflowModule, user]);

  useEffect(
    () => moduleHost.whenANewBuildComes((moduleId) => moduleId === workflowModule.id && setBuildsSeen((seen) => seen + 1)),
    [moduleHost, workflowModule.id],
  );

  return (
    <ModulePart
      key={buildsSeen}
      moduleId={workflowModule.id}
      dataEntry={HEADER}
      args={args}
      properties={properties}
      place="other"
      partsOf={buttonsOf}
      label={texts('header.partsOfTheModules')}
      testId="header-parts"
      size="small"
      sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
    />
  );
}

// The extension point `Header` (`Q-EXTENSION-POINTS`): every module the user may see is asked for
// its buttons. A module that names no header, or answers with nothing, adds nothing.
export function HeaderParts({ user }: { user: User }) {
  const moduleHost = useModuleHost();
  const [workflowModules, setWorkflowModules] = useState<WorkflowModule[]>([]);

  useEffect(() => {
    let isLeft = false;
    moduleHost.registry
      .modules()
      .then((modules) => !isLeft && setWorkflowModules(modules))
      .catch((error: unknown) => console.error('The workflow modules of the user could not be read.', error));
    return () => {
      isLeft = true;
    };
  }, [moduleHost]);

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      {workflowModules.map((workflowModule) => (
        <ButtonsOfOneModule key={workflowModule.id} workflowModule={workflowModule} user={user} />
      ))}
    </Box>
  );
}
