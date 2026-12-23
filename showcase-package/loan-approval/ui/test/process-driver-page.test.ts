import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProcessDriverPage from '../src/dev-shell/ProcessDriverPage.vue';

const answers = (routes: Record<string, () => Response>) =>
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname;
    const answer = routes[path];
    return answer ? answer() : new Response('not found', { status: 404 });
  });

const json = (body: unknown) => () => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

describe('the page Process driver of the dev shell', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the states of the driver and brings a case to the chosen one', async () => {
    answers({
      '/wm/loan-approval/api/process-driver/states': json(['MODULE_READY']),
      '/wm/loan-approval/api/process-driver/advance-to': json({ state: 'MODULE_READY' }),
    });

    const page = mount(ProcessDriverPage, { props: { language: 'en' } });
    await flushPromises();
    expect(page.find('[data-testid=state]').text()).toContain('MODULE_READY');

    await page.find('[data-testid=advance]').trigger('click');
    await flushPromises();
    expect(page.find('[data-testid=reached]').text()).toContain('MODULE_READY');
    expect(page.find('[data-testid=reached]').text()).toContain('nobody has a task to do in this state');
  });

  it('says how to switch the driver on when the module does not answer', async () => {
    answers({});

    const page = mount(ProcessDriverPage, { props: { language: 'en' } });
    await flushPromises();

    expect(page.find('[data-testid=driver-off]').text()).toContain('process-driver.enabled=true');
  });

  it('speaks German when the cockpit says so', async () => {
    answers({ '/wm/loan-approval/api/process-driver/states': json(['MODULE_READY']) });

    const page = mount(ProcessDriverPage, { props: { language: 'de' } });
    await flushPromises();

    expect(page.text()).toContain('Prozesstreiber');
    expect(page.text()).toContain('Zustand');
  });

  it('offers every demo point of the module and shows the case and the task the driver brought it to', async () => {
    answers({
      '/wm/loan-approval/api/process-driver/states': json(['LOAN_REQUESTED', 'DOCUMENTS_BEING_CHECKED', 'WAITING_FOR_MISSING_DOCUMENTS', 'MANUAL_RATING_OPEN', 'RISK_ASSESSMENT_OPEN', 'APPROVAL_OPEN', 'WAITING_FOR_PARTNER_BANKS', 'WAITING_FOR_INTEREST_RATES', 'CHECK_CONTRACT_OPEN', 'WITHDRAWAL_PERIOD']),
      '/wm/loan-approval/api/process-driver/advance-to': json({ state: 'APPROVAL_OPEN', caseId: 'CASE-1', userTaskId: 'task-1' }),
    });

    const page = mount(ProcessDriverPage, { props: { language: 'en' } });
    await flushPromises();
    const options = page.findAll('[data-testid=state] option').map((option) => option.text());
    expect(options).toEqual(['LOAN_REQUESTED', 'DOCUMENTS_BEING_CHECKED', 'WAITING_FOR_MISSING_DOCUMENTS', 'MANUAL_RATING_OPEN', 'RISK_ASSESSMENT_OPEN', 'APPROVAL_OPEN', 'WAITING_FOR_PARTNER_BANKS', 'WAITING_FOR_INTEREST_RATES', 'CHECK_CONTRACT_OPEN', 'WITHDRAWAL_PERIOD']);

    await page.find('[data-testid=state]').setValue('APPROVAL_OPEN');
    await page.find('[data-testid=advance]').trigger('click');
    await flushPromises();
    expect(page.find('[data-testid=reached]').text()).toContain('APPROVAL_OPEN');
    expect(page.find('[data-testid=reached]').text()).toContain('CASE-1');
    expect(page.find('[data-testid=reached]').text()).toContain('task-1');
  });

  it('tells why a demo point was not reached', async () => {
    vi.stubGlobal('fetch', async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/states')) {
        return new Response(JSON.stringify(['APPROVAL_OPEN']), { headers: { 'content-type': 'application/json' } });
      }
      return new Response('The state APPROVAL_OPEN was not reached: no task after PT1M', { status: 500, headers: { 'content-type': 'text/plain' } });
    });

    const page = mount(ProcessDriverPage, { props: { language: 'en' } });
    await flushPromises();
    await page.find('[data-testid=advance]').trigger('click');
    await flushPromises();

    expect(page.find('[data-testid=failure]').exists()).toBe(true);
  });
});
