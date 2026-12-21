import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { GuiApiError } from '../api/client';
import { OfficialNotificationConfigApi } from '../api/clients';
import type {
  NotificationConfiguration,
  NotificationMedium,
  NotificationWorkflow,
  RecipientMediumConfiguration,
  WorkflowNotificationConfiguration,
} from '../api/generated/official-gui-api';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';

const notificationSettings = new OfficialNotificationConfigApi();

interface WhatTheScreenShows {
  channels: NotificationMedium[];
  kindsOfCases: NotificationWorkflow[];
  configuration: NotificationConfiguration;
  whereEachChannelReachesTheUser: RecipientMediumConfiguration[];
}

async function loadTheSettings(): Promise<WhatTheScreenShows> {
  const [channels, kindsOfCases, configuration, whereEachChannelReachesTheUser] = await Promise.all([
    notificationSettings.getNotificationMedia(),
    notificationSettings.getNotificationWorkflows(),
    notificationSettings.getNotificationConfiguration(),
    notificationSettings.getRecipientConfiguration(),
  ]);
  return { channels, kindsOfCases, configuration: configuration ?? {}, whereEachChannelReachesTheUser };
}

/** The key of a kind of case in `perWorkflow`. */
const keyOf = ({ workflowModuleId, bpmnProcessId }: NotificationWorkflow) => `${workflowModuleId}#${bpmnProcessId}`;

// A row of a kind of case follows the row "all cases" while it has no entry, has channels of its
// own, or gets no notification at all.
type ChoiceOfARow = 'likeAllCases' | 'ownChannels' | 'never';

function choiceOf(entry: WorkflowNotificationConfiguration | undefined): ChoiceOfARow {
  if (!entry) return 'likeAllCases';
  return entry.none ? 'never' : 'ownChannels';
}

type StateOfTheScreen = { loading: true } | { loading: false; failed: true } | { loading: false; failed: false; shown: WhatTheScreenShows };

// The settings of the notifications: which cases the user wants to hear about, on which channel,
// and where each channel reaches the user. Everything comes from the endpoints of the GUI API.
export function NotificationSettings() {
  const texts = useTexts();
  const [state, setState] = useState<StateOfTheScreen>({ loading: true });

  useEffect(() => {
    let isStillShown = true;
    loadTheSettings().then(
      (shown) => isStillShown && setState({ loading: false, failed: false, shown }),
      () => isStillShown && setState({ loading: false, failed: true }),
    );
    return () => {
      isStillShown = false;
    };
  }, []);

  if (state.loading) {
    return <Typography role="status">{texts('notifications.loading')}</Typography>;
  }
  if (state.failed) {
    return <Typography role="alert">{texts('notifications.loadFailed')}</Typography>;
  }
  return (
    <Stack spacing={4}>
      <WhatTheUserWants shown={state.shown} />
      {state.shown.whereEachChannelReachesTheUser.map((channel) => (
        <WhereAChannelReachesTheUser key={channel.medium} channel={channel} />
      ))}
    </Stack>
  );
}

// The table of what the user wants: a column per channel, the row "all cases" first, then a row
// per kind of case. `PUT /notifications/config` stores the whole table at once.
function WhatTheUserWants({ shown }: { shown: WhatTheScreenShows }) {
  const texts = useTexts();
  const { language } = useLanguage();
  const [configuration, setConfiguration] = useState<NotificationConfiguration>(shown.configuration);
  const [outcome, setOutcome] = useState<'saved' | 'failed' | undefined>();
  const nameOf = (channel: NotificationMedium) => textInLanguage(channel.name ?? {}, language) ?? channel.type;
  const allCases = configuration.globalAllViaMedium ?? {};
  const perWorkflow = configuration.perWorkflow ?? {};

  const change = (changed: NotificationConfiguration) => {
    setConfiguration(changed);
    setOutcome(undefined);
  };
  const chooseForAllCases = (channel: string, wanted: boolean) =>
    change({ ...configuration, globalAllViaMedium: { ...allCases, [channel]: wanted } });
  const chooseForAKind = (key: string, entry: WorkflowNotificationConfiguration | undefined) => {
    const { [key]: _earlier, ...others } = perWorkflow;
    change({ ...configuration, perWorkflow: entry ? { ...others, [key]: entry } : others });
  };
  const chooseTheRow = (key: string, choice: ChoiceOfARow) => {
    if (choice === 'likeAllCases') chooseForAKind(key, undefined);
    // A row with channels of its own starts with the channels of the row "all cases".
    if (choice === 'ownChannels') chooseForAKind(key, { allViaMedium: { ...allCases } });
    if (choice === 'never') chooseForAKind(key, { none: true });
  };
  const save = () =>
    notificationSettings.saveNotificationConfiguration({ notificationConfiguration: configuration }).then(
      () => setOutcome('saved'),
      () => setOutcome('failed'),
    );

  return (
    <Box component="section" aria-labelledby="notifications-what">
      <Typography id="notifications-what" variant="h6" component="h2">
        {texts('notifications.whatTitle')}
      </Typography>
      <Table size="small" aria-labelledby="notifications-what" sx={{ width: 'auto' }}>
        <TableHead>
          <TableRow>
            <TableCell>{texts('notifications.cases')}</TableCell>
            <TableCell>{texts('notifications.choice')}</TableCell>
            {shown.channels.map((channel) => (
              <TableCell key={channel.type}>{nameOf(channel)}</TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <TableCell component="th" scope="row">
              {texts('notifications.allCases')}
            </TableCell>
            <TableCell />
            {shown.channels.map((channel) => (
              <TableCell key={channel.type}>
                <Checkbox
                  checked={allCases[channel.type] ?? false}
                  onChange={(_event, wanted) => chooseForAllCases(channel.type, wanted)}
                  slotProps={{ input: { 'aria-label': texts('notifications.channelFor', { channel: nameOf(channel), cases: texts('notifications.allCases') }) } }}
                />
              </TableCell>
            ))}
          </TableRow>
          {shown.kindsOfCases.map((kind) => {
            const key = keyOf(kind);
            const title = textInLanguage(kind.workflowTitle ?? {}, language) ?? key;
            const entry = perWorkflow[key];
            const choice = choiceOf(entry);
            // The boxes of a row show what holds for it, also while it follows the row "all cases".
            const wantedOn = (channel: string) =>
              choice === 'likeAllCases' ? (allCases[channel] ?? false) : choice === 'ownChannels' && (entry?.allViaMedium?.[channel] ?? false);
            return (
              <TableRow key={key}>
                <TableCell component="th" scope="row">
                  {title}
                </TableCell>
                <TableCell>
                  <Select
                    size="small"
                    value={choice}
                    onChange={(event) => chooseTheRow(key, event.target.value as ChoiceOfARow)}
                    inputProps={{ 'aria-label': texts('notifications.choiceFor', { cases: title }) }}
                  >
                    <MenuItem value="likeAllCases">{texts('notifications.likeAllCases')}</MenuItem>
                    <MenuItem value="ownChannels">{texts('notifications.ownChannels')}</MenuItem>
                    <MenuItem value="never">{texts('notifications.never')}</MenuItem>
                  </Select>
                </TableCell>
                {shown.channels.map((channel) => (
                  <TableCell key={channel.type}>
                    <Checkbox
                      checked={wantedOn(channel.type)}
                      disabled={choice !== 'ownChannels'}
                      onChange={(_event, wanted) =>
                        chooseForAKind(key, { allViaMedium: { ...entry?.allViaMedium, [channel.type]: wanted } })
                      }
                      slotProps={{ input: { 'aria-label': texts('notifications.channelFor', { channel: nameOf(channel), cases: title }) } }}
                    />
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', marginTop: 2 }}>
        <Button variant="contained" onClick={save}>
          {texts('notifications.save')}
        </Button>
        <Typography role="status">
          {outcome === 'saved' && texts('notifications.saved')}
          {outcome === 'failed' && texts('notifications.saveFailed')}
        </Typography>
      </Stack>
    </Box>
  );
}

// The fields of one channel, for example the address of the mails. The cockpit refuses a value the
// channel cannot use with one line of text, and that text stands at the field.
function WhereAChannelReachesTheUser({ channel }: { channel: RecipientMediumConfiguration }) {
  const texts = useTexts();
  const { language } = useLanguage();
  const fields = channel.values ?? [];
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(fields.map(({ type, value }) => [type, value ?? ''])),
  );
  const [refusal, setRefusal] = useState<string | undefined>();
  const [outcome, setOutcome] = useState<'saved' | 'failed' | undefined>();
  const name = textInLanguage(channel.name ?? {}, language) ?? channel.medium;
  const headingId = `notifications-where-${channel.medium}`;

  const save = () => {
    setRefusal(undefined);
    setOutcome(undefined);
    notificationSettings.saveRecipientConfiguration({ mediumType: channel.medium, body: values }).then(
      () => setOutcome('saved'),
      (error: unknown) => {
        if (error instanceof GuiApiError && error.status === 400 && typeof error.body === 'string') {
          setRefusal(error.body);
        } else {
          setOutcome('failed');
        }
      },
    );
  };

  return (
    <Box component="section" aria-labelledby={headingId}>
      <Typography id={headingId} variant="h6" component="h2">
        {texts('notifications.whereTitle', { channel: name })}
      </Typography>
      <Stack spacing={2} sx={{ maxWidth: 480, marginTop: 1 }}>
        {fields.map(({ type, title, description }) => (
          <TextField
            key={type}
            label={textInLanguage(title ?? {}, language) ?? type}
            helperText={refusal ?? textInLanguage(description ?? {}, language)}
            error={!!refusal}
            value={values[type] ?? ''}
            onChange={(event) => {
              setValues({ ...values, [type]: event.target.value });
              setOutcome(undefined);
            }}
          />
        ))}
      </Stack>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', marginTop: 2 }}>
        <Button variant="contained" onClick={save}>
          {texts('notifications.saveChannel', { channel: name })}
        </Button>
        <Typography role="status">
          {outcome === 'saved' && texts('notifications.saved')}
          {outcome === 'failed' && texts('notifications.saveFailed')}
        </Typography>
      </Stack>
    </Box>
  );
}
