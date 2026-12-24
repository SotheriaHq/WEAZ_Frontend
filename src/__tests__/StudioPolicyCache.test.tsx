import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreWizardData } from '@/types/storeWizard';
import StorePoliciesSettings from '@/components/settings/tabs/StorePoliciesSettings';
import { queryKeys } from '@/query/queryKeys';

const state = vi.hoisted(() => ({ actorId: 'actor-a', brandId: 'actor-a-brand' }));
const delivery = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), scopeBump: 0 }));
vi.mock('@/api/httpClient', () => ({
  apiClient: { get: delivery.get, patch: delivery.patch },
  getApiSecurityIdentity: () => state.actorId,
  getApiSessionScope: () => (state.actorId === 'actor-a' ? 1 : 2) + delivery.scopeBump,
}));
vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({ label, options, onChange, value }: { label: string; options: { value: string; label: string }[]; onChange: (value: string) => void; value: string }) =>
    <label>{label}<select value={value} onChange={event => onChange(event.target.value)}>
      <option value="">Choose</option>{options.map(row => <option key={row.value} value={row.value}>{row.label}</option>)}
    </select></label>,
}));
const api = vi.hoisted(() => ({ policies: vi.fn(), general: vi.fn(), savePolicies: vi.fn(), saveProfile: vi.fn(), impact: vi.fn() }));
vi.mock('react-redux', () => ({ useSelector: (select: (s: unknown) => unknown) => select({ user: { profile: { id: state.actorId, activeBrandId: state.brandId } } }) }));
vi.mock('@/api/StoreApi', () => ({ getStorePolicies: api.policies, getStoreGeneralSettings: api.general, updateStorePolicies: api.savePolicies, updateStoreProfile: api.saveProfile, getCustomOrderLeadTimeImpact: api.impact }));
vi.mock('@/components/store/wizard/StorePoliciesStep', () => ({ default: ({ data, onChange, onContinue, customOrderLeadTimeNotice }: { data: StoreWizardData; onChange: (update: Partial<StoreWizardData>) => void; onContinue: () => void; customOrderLeadTimeNotice?: ReactNode }) => <div>
  <input aria-label="Contact email" value={data.contactEmail} onChange={(e) => onChange({ contactEmail: e.target.value })} />
  <input aria-label="Lead time" value={data.customOrderLeadTime} onChange={(e) => onChange({ customOrderLeadTime: e.target.value as StoreWizardData['customOrderLeadTime'] })} />
  {customOrderLeadTimeNotice}
  <button onClick={onContinue}>Save policies</button>
</div> }));

let client: QueryClient;
function mount() {
  return render(<QueryClientProvider client={client}><StorePoliciesSettings /></QueryClientProvider>);
}
beforeEach(() => {
  state.actorId = 'actor-a'; state.brandId = 'actor-a-brand';
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 180_000, gcTime: 1_800_000 } } });
  vi.clearAllMocks();
  delivery.get.mockReset().mockResolvedValue({ data: { enabled: false, revision: null } });
  delivery.patch.mockReset();
  delivery.scopeBump = 0;
  api.policies.mockResolvedValue({ brandId: 'actor-a-brand', returnsAccepted: true });
  api.general.mockResolvedValue({ brandId: 'actor-a-brand', contactEmail: 'brand@example.invalid' });
  api.savePolicies.mockResolvedValue({}); api.saveProfile.mockResolvedValue({});
});
afterEach(() => { cleanup(); client.clear(); });

describe('Studio policy cache and draft protection', () => {
  it('does not invalidate until both writes settle after a partial failure', async () => {
    let finishPolicyWrite!: () => void;
    api.savePolicies.mockImplementation(() => new Promise<void>((resolve) => { finishPolicyWrite = resolve; }));
    api.saveProfile.mockRejectedValue(new Error('profile failed first'));
    mount(); await screen.findByDisplayValue('brand@example.invalid');
    fireEvent.click(screen.getByRole('button', { name: 'Save policies' }));
    await act(async () => { await Promise.resolve(); });
    expect(api.policies).toHaveBeenCalledTimes(1);
    await act(async () => { finishPolicyWrite(); });
    await waitFor(() => expect(api.policies).toHaveBeenCalledTimes(2));
  });

  it('renders the cached policies immediately on a revisit without duplicate requests', async () => {
    mount(); await screen.findByDisplayValue('brand@example.invalid');
    cleanup(); mount();
    expect(screen.getByDisplayValue('brand@example.invalid')).toBeTruthy();
    expect(api.policies).toHaveBeenCalledTimes(1);
    expect(api.general).toHaveBeenCalledTimes(1);
  });
  it('shares the same general-settings cache as Store profile', async () => {
    client.setQueryData(queryKeys.store.generalSettings('actor-a', 'actor-a-brand'), { brandId: 'actor-a-brand', contactEmail: 'cached@example.invalid' });
    mount(); await screen.findByDisplayValue('cached@example.invalid');
    expect(api.general).not.toHaveBeenCalled();
  });
  it('does not replace unsaved edits when either resource refreshes', async () => {
    mount(); const input = await screen.findByLabelText('Contact email');
    await waitFor(() => expect((input as HTMLInputElement).value).toBe('brand@example.invalid'));
    fireEvent.change(input, { target: { value: 'draft@example.invalid' } });
    api.general.mockResolvedValue({ brandId: 'actor-a-brand', contactEmail: 'new-server@example.invalid' });
    await act(async () => { await client.refetchQueries({ queryKey: ['store'] }); });
    expect(screen.getByDisplayValue('draft@example.invalid')).toBeTruthy();
  });
  it('blocks the editable defaults after an initial error and supports retry', async () => {
    api.policies.mockRejectedValueOnce(new Error('offline'));
    mount(); await screen.findByRole('alert');
    expect(screen.queryByLabelText('Contact email')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry policies' }));
    await screen.findByDisplayValue('brand@example.invalid');
  });
  it('does not display account A data during account B first load', async () => {
    mount(); await screen.findByDisplayValue('brand@example.invalid'); cleanup();
    state.actorId = 'actor-b'; state.brandId = 'actor-b-brand'; api.general.mockImplementation(() => new Promise(() => {}));
    mount(); expect(screen.queryByDisplayValue('brand@example.invalid')).toBeNull();
    expect(screen.queryByLabelText('Contact email')).toBeNull();
  });
  it('revalidates both resources after a partial save failure', async () => {
    api.saveProfile.mockRejectedValue(new Error('profile write unavailable'));
    mount(); await screen.findByDisplayValue('brand@example.invalid');
    fireEvent.click(screen.getByRole('button', { name: 'Save policies' }));
    await waitFor(() => expect(api.policies).toHaveBeenCalledTimes(2));
    expect(api.general).toHaveBeenCalledTimes(2);
  });
  it('warns which designs a shorter custom-order lead time will shorten before saving', async () => {
    api.policies.mockResolvedValue({ brandId: 'actor-a-brand', returnsAccepted: true, shippingRules: { customOrderSettings: { customOrdersEnabled: true, leadTime: '4-7' } } });
    api.impact.mockResolvedValue({ leadTime: '1-2', maxDays: 2, affectedCount: 3, designCount: 2, productCount: 1, affected: [
      { id: 'd1', title: 'Agbada Set', sourceType: 'DESIGN', productionLeadDays: 7 },
      { id: 'd2', title: 'Buba', sourceType: 'DESIGN', productionLeadDays: 5 },
    ] });
    mount(); const input = await screen.findByLabelText('Lead time');
    await waitFor(() => expect((input as HTMLInputElement).value).toBe('4-7'));
    expect(api.impact).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '1-2' } });
    const notice = await screen.findByRole('status');
    expect(api.impact).toHaveBeenCalledWith('1-2', expect.anything());
    expect(notice.textContent).toContain('Saving will shorten 2 designs and 1 product to 2 production days.');
    expect(notice.textContent).toContain('Agbada Set');
    expect(notice.textContent).toContain('7 → 2 days');
    expect(notice.textContent).toContain('and 1 more.');
    fireEvent.change(input, { target: { value: '4-7' } });
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });
});

const deliveryContract = {
  enabled: true, revision: 'server-revision', rules: [],
  destinations: [{ destinationId: 'ng-la', countryCode: 'NG', countryLabel: 'Nigeria', subdivisionCode: 'LA', subdivisionLabel: 'Lagos', timeZones: ['Africa/Lagos'] }],
  methods: [{ methodId: 'standard', label: 'Standard Shipping' }], currencies: ['NGN'], calendars: ['CALENDAR_DAYS'],
};
function fillDeliveryRule() {
  fireEvent.click(screen.getByRole('button', { name: 'New rule' }));
  fireEvent.change(screen.getByLabelText('Destination'), { target: { value: 'ng-la' } });
  fireEvent.change(screen.getByLabelText('Delivery method'), { target: { value: 'standard' } });
  expect(screen.getByLabelText('Time zone')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Africa/Lagos' } });
  fireEvent.change(screen.getByLabelText('Shipping fee (₦)'), { target: { value: '2500.50' } });
  for (const [label, value] of [['Earliest dispatch (days)', '1'], ['Latest dispatch (days)', '2'], ['Shortest transit (days)', '2'], ['Longest transit (days)', '4']]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));
}

describe('curated seller standard delivery rules', () => {
  it('does not expose rule editing or write when disabled', async () => {
    mount();
    await screen.findByDisplayValue('brand@example.invalid');
    await waitFor(() => expect(delivery.get).toHaveBeenCalledOnce());
    expect(screen.queryByRole('button', { name: 'New rule' })).not.toBeInTheDocument();
    expect(delivery.patch).not.toHaveBeenCalled();
  });

  it('saves only an explicit rule using curated choices and the same read revision', async () => {
    delivery.get.mockResolvedValue({ data: deliveryContract });
    let resolve!: (value: { data: unknown }) => void;
    delivery.patch.mockImplementation(() => new Promise(r => { resolve = r; }));
    mount();
    await screen.findByRole('button', { name: 'New rule' });
    fillDeliveryRule();
    expect(delivery.patch).not.toHaveBeenCalled();
    const save = screen.getByRole('button', { name: 'Save delivery rules' });
    fireEvent.click(save);
    fireEvent.click(save);
    const rule = { countryCode: 'NG', subdivisionCode: 'LA', methodId: 'standard', timeZone: 'Africa/Lagos', currency: 'NGN',
      calendar: 'CALENDAR_DAYS', dispatchMinDays: 1, dispatchMaxDays: 2, transitMinDays: 2, transitMaxDays: 4, rateMinor: 250050 };
    expect(delivery.patch).toHaveBeenCalledOnce();
    expect(delivery.patch).toHaveBeenCalledWith('/store/policies/standard-delivery-options', {
      standardDeliveryRules: [rule], standardDeliveryRulesExpectedRevision: 'server-revision',
    }, expect.objectContaining({ _authScope: 1, _securityIdentity: 'actor-a' }));
    await act(async () => resolve({ data: { ...deliveryContract, rules: [rule], revision: 'new-server-revision' } }));
    expect(await screen.findByText('Standard delivery rules saved.')).toBeVisible();
    expect(api.savePolicies).not.toHaveBeenCalled();
    expect(api.saveProfile).not.toHaveBeenCalled();
  });

  it('does not overwrite or auto-retry when the revision changes', async () => {
    delivery.get.mockResolvedValue({ data: deliveryContract });
    delivery.patch.mockRejectedValue({ isAxiosError: true, response: { status: 409 } });
    mount();
    await screen.findByRole('button', { name: 'New rule' });
    fillDeliveryRule();
    fireEvent.click(screen.getByRole('button', { name: 'Save delivery rules' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('changed elsewhere');
    expect(screen.queryByRole('button', { name: 'Save delivery rules' })).not.toBeInTheDocument();
    expect(delivery.patch).toHaveBeenCalledOnce();
    delivery.get.mockResolvedValue({ data: { ...deliveryContract, revision: 'changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reload delivery rules' }));
    await screen.findByRole('button', { name: 'New rule' });
    expect(delivery.patch).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Save delivery rules' })).toBeDisabled();
  });
  it('does not submit rules loaded under a different session scope', async () => {
    delivery.get.mockResolvedValue({ data: deliveryContract });
    mount();
    await screen.findByRole('button', { name: 'New rule' });
    fillDeliveryRule();
    delivery.scopeBump = 10;
    fireEvent.click(screen.getByRole('button', { name: 'Save delivery rules' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your sign-in changed');
    expect(delivery.patch).not.toHaveBeenCalled();
  });
});
