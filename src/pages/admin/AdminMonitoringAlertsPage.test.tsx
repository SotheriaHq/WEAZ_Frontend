import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminMonitoringPage from './AdminMonitoringPage';
import { MemoryRouter } from 'react-router-dom';
const actorState=vi.hoisted(()=>({id:'fixture-admin' as string|null}));
vi.mock('react-redux',()=>({useSelector:(select:(s:unknown)=>unknown)=>select({user:{profile:actorState.id?{id:actorState.id}:null}})}));

const {
  list,
  summary,
  getById,
  acknowledge,
  resolve,
  ignore,
  permissionState,
} = vi.hoisted(() => ({
  list: vi.fn(),
  summary: vi.fn(),
  getById: vi.fn(),
  acknowledge: vi.fn(),
  resolve: vi.fn(),
  ignore: vi.fn(),
  permissionState: {
    canRead: true,
    canManage: true,
  },
}));

vi.mock('@/api/AdminApi', () => ({
  adminAlertsApi: {
    list,
    summary,
    getById,
    acknowledge,
    resolve,
    ignore,
  },
}));

vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({
    hasPermission: (permission: string) => {
      if (permission === 'ALERTS_READ') return permissionState.canRead;
      if (permission === 'ALERTS_MANAGE') return permissionState.canManage;
      return true;
    },
  }),
}));

vi.mock('@/components/admin/AdminBreadcrumb', () => ({
  default: () => <nav aria-label="Breadcrumb">Monitoring</nav>,
}));

vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({
    label,
    value,
    onChange,
    options,
  }: {
    label?: string;
    value: string;
    onChange: (value: string) => void;
    options: Array<{ value: string; label: string }>;
  }) => (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const alert = {
  id: 'alert-1',
  category: 'WEBHOOK',
  severity: 'CRITICAL',
  event: 'PAYMENT_WEBHOOK_AMOUNT_CURRENCY_MISMATCH',
  title: 'Payment mismatch',
  message: 'Payment amount mismatch detected',
  status: 'OPEN',
  actorId: null,
  userId: null,
  entityType: 'PaymentAttempt',
  entityId: 'attempt-1',
  correlationId: 'corr-1',
  metadata: {
    paystackSecret: 'sk_live_sensitive',
    webhookSignature: 'raw-signature',
    safeCount: 1,
  },
  dedupeKey: 'dedupe-1',
  occurrenceCount: 1,
  firstSeenAt: '2026-05-31T10:00:00.000Z',
  lastSeenAt: '2026-05-31T10:05:00.000Z',
  createdAt: '2026-05-31T10:00:00.000Z',
  acknowledgedAt: null,
  acknowledgedBy: null,
  resolvedAt: null,
  resolvedBy: null,
  ignoredAt: null,
  ignoredBy: null,
  notificationQueuedAt: '2026-05-31T10:06:00.000Z',
  emailQueuedAt: '2026-05-31T10:06:00.000Z',
};

describe('AdminMonitoringPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actorState.id='fixture-admin';
    permissionState.canRead = true;
    permissionState.canManage = true;
    summary.mockResolvedValue({
      data: {
        data: {
          open: 1,
          acknowledged: 0,
          resolved: 0,
          ignored: 0,
          critical: 1,
          paymentWebhook: 1,
          ranking: 0,
          uploadSecurity: 0,
        },
      },
    });
    list.mockResolvedValue({
      data: {
        data: {
          items: [alert],
          nextCursor: null,
        },
      },
    });
    getById.mockResolvedValue({ data: { data: alert } });
    acknowledge.mockResolvedValue({
      data: { data: { ...alert, status: 'ACKNOWLEDGED' } },
    });
    resolve.mockResolvedValue({ data: { data: { ...alert, status: 'RESOLVED' } } });
    ignore.mockResolvedValue({ data: { data: { ...alert, status: 'IGNORED' } } });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders summary, list, and redacted alert detail', async () => {
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);

    expect(await screen.findByText('Operational Alerts')).toBeTruthy();
    expect(screen.getAllByText('Redacted metadata').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Data loads from/)).toBeNull();
    expect(await screen.findByText('Payment mismatch')).toBeTruthy();

    fireEvent.click(screen.getByText('Payment mismatch'));

    await waitFor(() => expect(getById).toHaveBeenCalledWith('alert-1'));
    expect(screen.getAllByText('Redacted metadata').length).toBeGreaterThan(0);
    expect(screen.queryByText('sk_live_sensitive')).toBeNull();
    expect(screen.queryByText('raw-signature')).toBeNull();
    expect(screen.getAllByText('[REDACTED]').length).toBeGreaterThan(0);
  });

  it('words an alert that arrives with only a code', async () => {
    const coded = { ...alert, title: 'QUEUE_REFUND_NEEDS_ATTENTION', event: 'QUEUE_REFUND_NEEDS_ATTENTION' };
    list.mockResolvedValue({ data: { data: { items: [coded], nextCursor: null } } });
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);

    expect(await screen.findByText('A waiting-order refund needs attention')).toBeTruthy();
    expect(screen.queryByText('QUEUE_REFUND_NEEDS_ATTENTION')).toBeNull();
    expect(screen.queryByText('CRITICAL')).toBeNull();
  });

  it('allows permitted admins to acknowledge alerts', async () => {
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);

    fireEvent.click(await screen.findByText('Payment mismatch'));
    fireEvent.click(await screen.findByRole('button', { name: 'Acknowledge' }));

    await waitFor(() => expect(acknowledge).toHaveBeenCalledWith('alert-1'));
  });

  it('hides lifecycle actions without manage permission', async () => {
    permissionState.canManage = false;

    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);

    fireEvent.click(await screen.findByText('Payment mismatch'));

    expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull();
    expect(
      screen.getByText('Alert lifecycle actions require the alerts.manage permission.'),
    ).toBeTruthy();
  });

  it('shows a safe 403 state without read permission', () => {
    permissionState.canRead = false;

    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);

    expect(
      screen.getByText('You do not have permission to view operational alerts.'),
    ).toBeTruthy();
    expect(list).not.toHaveBeenCalled();
  });

  it('passes filter changes to the alert list API', async () => {
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);

    await screen.findByText('Payment mismatch');
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'PAYMENT' },
    });

    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          category: 'PAYMENT',
          status: 'OPEN',
        }),
      ),
    );
  });

  it('keeps authoritative high-volume summary independent of the bounded list and a filtered empty result', async () => {
    const total = 123456789;
    const page = Array.from({ length: 50 }, (_, index) => ({
      ...alert,
      id: `synthetic-alert-${index + 1}`,
      title: `Synthetic alert ${index + 1}`,
      dedupeKey: `fixture-${index + 1}`,
    }));
    summary.mockResolvedValue({ data: { data: {
      open: total, acknowledged: 0, resolved: 0, ignored: 0,
      critical: 50, paymentWebhook: 50, ranking: 0, uploadSecurity: 0,
    } } });
    list.mockImplementation(async (params: Record<string, string>) => ({
      data: { data: { items: params.category === 'PAYMENT' ? [] : params.cursor ? [{...alert,id:'synthetic-alert-51',title:'Synthetic alert 51'}] : page,
        nextCursor: params.category === 'PAYMENT' || params.cursor ? null : 'synthetic-alert-50' } },
    }));
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(await screen.findByText('Synthetic alert 50')).toBeTruthy();
    expect(screen.getAllByText(/^Synthetic alert [0-9]+$/)).toHaveLength(50);
    expect(screen.getByText(total.toLocaleString())).toBeTruthy();
    expect(list).toHaveBeenLastCalledWith({ limit: '50', status: 'OPEN' });
    expect(screen.getByRole('button',{name:'Previous page'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(await screen.findByText('Synthetic alert 51')).toBeTruthy();
    expect(screen.getAllByText(/^Synthetic alert [0-9]+$/)).toHaveLength(1);
    expect(screen.getByText(total.toLocaleString())).toBeTruthy();
    expect(list).toHaveBeenLastCalledWith({ limit:'50', status:'OPEN', cursor:'synthetic-alert-50' });
    expect(screen.getByRole('button',{name:'Next page'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name:'Previous page'}));
    expect(await screen.findByText('Synthetic alert 50')).toBeTruthy();
    expect(screen.getAllByText(/^Synthetic alert [0-9]+$/)).toHaveLength(50);
    expect(list).toHaveBeenLastCalledWith({ limit:'50', status:'OPEN' });

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'PAYMENT' } });
    expect(await screen.findByText('No alerts match the current filters.')).toBeTruthy();
    expect(screen.queryByText('Synthetic alert 50')).toBeNull();
    expect(screen.getByText(total.toLocaleString())).toBeTruthy();
    expect(list).toHaveBeenLastCalledWith({ limit: '50', status: 'OPEN', category: 'PAYMENT' });

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Synthetic alert 50')).toBeTruthy();
    expect(screen.getAllByText(/^Synthetic alert [0-9]+$/)).toHaveLength(50);
    expect(screen.getByText(total.toLocaleString())).toBeTruthy();
    expect(list).toHaveBeenLastCalledWith({ limit: '50', status: 'OPEN' });
    expect(getById).not.toHaveBeenCalled();
    expect(acknowledge).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(ignore).not.toHaveBeenCalled();
  });

  it('ignores an in-flight continuation after filters change and leaves a failed page retryable', async () => {
    const first = {...alert,title:'Initial alert'};
    const late = {...alert,id:'alert-late',title:'Late continuation'};
    let releasePage: ((result: unknown) => void) | undefined;
    list.mockImplementation((params: Record<string,string>) => {
      if (params.category === 'PAYMENT') return Promise.resolve({ data: { data: {items:[],nextCursor:null} } });
      if (params.cursor) return new Promise(resolvePage=>{releasePage=resolvePage;});
      return Promise.resolve({ data: { data: {items:[first],nextCursor:'alert-1'} } });
    });
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(await screen.findByText('Initial alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(screen.getByRole('button',{name:'Next page'})).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Category'),{target:{value:'PAYMENT'}});
    expect(await screen.findByText('No alerts match the current filters.')).toBeTruthy();
    await waitFor(()=>expect(releasePage).toBeDefined());
    // Resolve the old same-admin response after the new filtered request settles.
    await act(async()=>{releasePage?.({data:{data:{items:[late],nextCursor:null}}});});
    expect(screen.queryByText('Late continuation')).toBeNull();
    expect(screen.queryByRole('button',{name:'Next page'})).toBeNull();

    fireEvent.click(screen.getByRole('button',{name:'Clear filters'}));
    expect(await screen.findByText('Initial alert')).toBeTruthy();
    list.mockRejectedValueOnce(new Error('Synthetic continuation failure'));
    fireEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(await screen.findByText('Could not load the requested alert page. The previous page is unchanged.')).toBeTruthy();
    expect(screen.getByText('Initial alert')).toBeTruthy();
    expect(screen.getByRole('button',{name:'Next page'})).not.toBeDisabled();
    expect(acknowledge).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(ignore).not.toHaveBeenCalled();
  });

  it.each([
    ['empty cursor', {items:[alert],nextCursor:''}],
    ['non-string cursor', {items:[alert],nextCursor:false}],
    ['wrong final row cursor', {items:[alert],nextCursor:'not-last-id'}],
    ['missing cursor at a full boundary', {items:Array.from({length:50},(_,i)=>({...alert,id:`row-${i}`}))}],
    ['oversize first page', {items:Array.from({length:51},(_,i)=>({...alert,id:`row-${i}`})),nextCursor:null}],
  ])('rejects a malformed initial page: %s', async (_name,payload) => {
    list.mockResolvedValue({data:{data:payload}});
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(await screen.findByText('Operational alerts did not load.')).toBeTruthy();
    expect(screen.getByText('Alert list unavailable.')).toBeTruthy();
    expect(screen.queryByRole('button',{name:'Next page'})).toBeNull();
    expect(screen.queryByText('Payment mismatch')).toBeNull();
  });

  it.each([
    ['repeated cursor', {items:[alert],nextCursor:'alert-1'}],
    ['wrong final row cursor', {items:[{...alert,id:'alert-2'}],nextCursor:'other-id'}],
    ['false terminal', {items:[{...alert,id:'alert-2'}],nextCursor:0}],
    ['oversize continuation', {items:Array.from({length:51},(_,i)=>({...alert,id:`row-${i}`})),nextCursor:null}],
  ])('retains the previous page on malformed continuation: %s', async (_name,payload) => {
    list.mockResolvedValueOnce({data:{data:{items:[alert],nextCursor:'alert-1'}}});
    list.mockResolvedValueOnce({data:{data:payload}});
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(await screen.findByText('Payment mismatch')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(await screen.findByText('Could not load the requested alert page. The previous page is unchanged.')).toBeTruthy();
    expect(screen.getAllByText('Payment mismatch')).toHaveLength(1);
    expect(screen.getByRole('button',{name:'Next page'})).not.toBeDisabled();
    expect(screen.getByRole('button',{name:'Previous page'})).toBeDisabled();
  });

  it('discards a deferred continuation when the actor loses permission and restores only the new actor list', async () => {
    let releasePage: ((value: unknown) => void) | undefined;
    list.mockResolvedValueOnce({data:{data:{items:[{...alert,title:'Old actor alert'}],nextCursor:'alert-1'}}});
    list.mockImplementationOnce(()=>new Promise(resolvePage=>{releasePage=resolvePage;}));
    const view=render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(await screen.findByText('Old actor alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(screen.getByRole('button',{name:'Next page'})).toBeDisabled();
    actorState.id='other-fixture-admin';permissionState.canRead=false;
    view.rerender(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(screen.getByText('You do not have permission to view operational alerts.')).toBeTruthy();
    await act(async()=>{releasePage?.({data:{data:{items:[{...alert,id:'private-late',title:'Old actor late alert'}],nextCursor:null}}});});
    expect(screen.queryByText('Old actor late alert')).toBeNull();
    permissionState.canRead=true;
    list.mockResolvedValueOnce({data:{data:{items:[{...alert,id:'new-actor-alert',title:'New actor alert'}],nextCursor:null}}});
    view.rerender(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(await screen.findByText('New actor alert')).toBeTruthy();
    expect(screen.queryByText('Old actor alert')).toBeNull();
    expect(screen.queryByText('Old actor late alert')).toBeNull();
    expect(getById).not.toHaveBeenCalled();
    expect(acknowledge).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(ignore).not.toHaveBeenCalled();
  });

  it.each(['filter','actor'])('does not refresh or update the new list after a stale %s action response', async (changed) => {
    let releaseAction: ((value: unknown) => void) | undefined;
    acknowledge.mockImplementationOnce(()=>new Promise(done=>{releaseAction=done;}));
    const view=render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Payment mismatch'));
    fireEvent.click(await screen.findByRole('button',{name:'Acknowledge'}));
    await waitFor(()=>expect(acknowledge).toHaveBeenCalledWith('alert-1'));
    list.mockResolvedValue({data:{data:{items:[],nextCursor:null}}});
    if(changed==='filter')fireEvent.change(screen.getByLabelText('Category'),{target:{value:'PAYMENT'}});
    else { actorState.id='new-fixture-actor';view.rerender(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>); }
    expect(await screen.findByText('No alerts match the current filters.')).toBeTruthy();
    const calls=list.mock.calls.length;
    await act(async()=>{releaseAction?.({data:{data:{...alert,status:'ACKNOWLEDGED',title:'Old action result'}}});});
    expect(list).toHaveBeenCalledTimes(calls);
    expect(screen.queryByText('Old action result')).toBeNull();
    expect(screen.getByText('No alerts match the current filters.')).toBeTruthy();
    expect(acknowledge).toHaveBeenCalledTimes(1);
    expect(resolve).not.toHaveBeenCalled();
    expect(ignore).not.toHaveBeenCalled();
  });

  it('renders genuinely confirmed zero alert summary without an unavailable error or action', async () => {
    summary.mockResolvedValue({ data: { data: {
      open: 0, acknowledged: 0, resolved: 0, ignored: 0,
      critical: 0, paymentWebhook: 0, ranking: 0, uploadSecurity: 0,
    } } });
    list.mockResolvedValue({ data: { data: { items: [], nextCursor: null } } });
    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);
    expect(await screen.findByText('No alerts match the current filters.')).toBeTruthy();
    for (const label of ['Open alerts','Critical alerts','Payment and webhook','Ranking and aggregation','Upload and security']) {
      expect(screen.getByText(label,{exact:true}).parentElement?.textContent).toMatch(/0$/);
    }
    expect(screen.queryByText('Unavailable',{exact:true})).toBeNull();
    expect(screen.queryByText('Operational alerts did not load.')).toBeNull();
    expect(screen.queryByRole('button',{name:'Clear filters'})).toBeNull();
    expect(acknowledge).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(ignore).not.toHaveBeenCalled();
  });

  it('shows endpoint diagnostics and retry when alerts fail to load', async () => {
    list.mockRejectedValueOnce({
      response: { status: 403, data: { message: 'Forbidden' } },
    });

    render(<MemoryRouter><AdminMonitoringPage /></MemoryRouter>);

    expect(await screen.findByText('Operational alerts did not load.')).toBeTruthy();
    expect(screen.getByText('Forbidden')).toBeTruthy();
    expect(
      screen.getByText(
        'Request: /admin/alerts | Status: 403 | Required permission: alerts.read',
      ),
    ).toBeTruthy();

    list.mockResolvedValueOnce({
      data: {
        data: {
          items: [alert],
          nextCursor: null,
        },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });
});
