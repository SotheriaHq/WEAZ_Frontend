import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider, dehydrate } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VerificationSubmittedPage from '@/pages/studio/store/VerificationSubmittedPage';
import StoreVerificationPage from '@/pages/studio/store/StoreVerificationPage';
import VerificationWizardPage from '@/pages/studio/store/VerificationWizardPage';
import { useVerificationWizardResource, verificationWizardKey } from '@/hooks/useVerificationWizardResource';
import { shouldDehydrateWiezQuery } from '@/query/queryPersistor';
import { PRIVATE_QUERY_ROOTS, queryKeys } from '@/query/queryKeys';

const state = vi.hoisted(() => ({ actorId: 'actor-a', brandId: 'brand-a', phoneNumber: '' }));
const dispatch = vi.hoisted(() => vi.fn());
const visitMine = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ status: vi.fn(), draft: vi.fn(), letter: vi.fn(), signed: vi.fn(), save: vi.fn() }));
vi.mock('react-redux', () => ({ useSelector: (select: (s: unknown) => unknown) => select({ user: { profile: { id: state.actorId, activeBrandId: state.brandId, brandCountry: 'Nigeria', phoneNumber: state.phoneNumber } } }), useDispatch: () => dispatch }));
vi.mock('@/api/BrandApi', () => ({ brandApi: { getVerificationStatus: api.status, getVerificationDraft: api.draft, getVerificationLetter: api.letter, getSignedS3KeyUrl: api.signed, saveVerificationDraft: api.save } }));
vi.mock('@/components/studio/verification/PersonalIdentityCheck', () => ({ default: () => null }));
vi.mock('@/api/PhysicalVerificationApi', () => ({ physicalVerificationApi: { mine: visitMine } }));
vi.mock('@/components/studio/verification/VisitScheduleModal', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/components/studio/verification/VisitScheduleModal')>(),
  default: ({ open, onClose }: { open: boolean; onClose: () => void }) => open ? (
    <div role="dialog" aria-label="Visit schedule">
      <button type="button" onClick={onClose}>Close schedule</button>
    </div>
  ) : null,
}));
let client: QueryClient;
const status = () => ({ brandId: state.brandId, verificationStatus: 'NOT_SUBMITTED', canSubmit: true, cooldownRemainingDays: 0, rejectionReasons: [], infoRequestedItems: [], badgeState: { isVerifiedBrand: false, verificationBadgeVisible: false, verifiedExplanationUrl: null } });
const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><MemoryRouter>{children}</MemoryRouter></QueryClientProvider>;
beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn().mockImplementation((query: string) => ({ matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() })) });
  state.actorId = 'actor-a'; state.brandId = 'brand-a'; state.phoneNumber = ''; vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 180_000, gcTime: 1_800_000, refetchOnMount: false } } });
  api.status.mockImplementation(async () => status());
  visitMine.mockResolvedValue(null);
  api.draft.mockResolvedValue({ source: 'DRAFT', draftData: { ownerLegalFirstName: 'Ada', ownerNin: 'private-evidence-value' } });
  api.letter.mockResolvedValue({ version: 1, title: 'Letter', body: 'Declaration', brandName: 'Ada Studio', ownerName: 'Ada' });
  api.save.mockResolvedValue({ ok: true });
});
afterEach(() => { cleanup(); client.clear(); });
describe('Studio verification cache', () => {
  it('keeps a warm saved draft phone instead of an older profile value', async () => {
    state.phoneNumber = '+2348011111111';
    api.draft.mockResolvedValue({ source: 'DRAFT', draftData: { ownerPhoneNumber: '+2348022222222' } });
    const hook = renderHook(() => useVerificationWizardResource(state.actorId, state.brandId), { wrapper: Wrapper });
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true)); cleanup();
    render(<VerificationWizardPage />, { wrapper: Wrapper });
    await waitFor(() => expect((document.querySelector('input[type="tel"]') as HTMLInputElement).value.replace(/\D/g, '')).toMatch(/8022222222$/));
  });

  it('cancels every request and removes private evidence when its query is cancelled', async () => {
    let finishDraft!: (value: unknown) => void;
    api.draft.mockImplementation(() => new Promise((resolve) => { finishDraft = resolve; }));
    renderHook(() => useVerificationWizardResource(state.actorId, state.brandId), { wrapper: Wrapper });
    await waitFor(() => expect(api.draft).toHaveBeenCalledTimes(1));
    const signal = api.draft.mock.calls[0][1].signal as AbortSignal;
    const key = verificationWizardKey(state.actorId, state.brandId);
    await act(async () => { await client.cancelQueries({ queryKey: key }); client.removeQueries({ queryKey: key }); });
    expect(signal.aborted).toBe(true);
    await act(async () => { finishDraft({ draftData: { ownerNin: 'late-private-value' } }); });
    expect(client.getQueryData(key)).toBeUndefined();
  });
  it('never dispatches the previous account after a delayed draft save', async () => {
    let finishSave!: (value: unknown) => void;
    api.save.mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
    render(<VerificationWizardPage />, { wrapper: Wrapper }); await screen.findByDisplayValue('Ada');
    fireEvent.change(screen.getByDisplayValue('Ada'), { target: { value: 'Edited before save' } });
    fireEvent.change(document.querySelector('input[type="tel"]')!, { target: { value: '8031234567' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    expect(api.save.mock.calls[0][1].ownerPhoneNumber).toBe('+2348031234567');
    cleanup(); state.actorId = 'actor-b'; dispatch.mockClear();
    await act(async () => { finishSave({ ok: true }); });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('uses the fresh saved draft phone before an older profile phone', async () => {
    state.phoneNumber = '+2348011111111';
    api.draft.mockResolvedValue({ source: 'DRAFT', draftData: { ownerPhoneNumber: '+2348022222222' } });
    render(<VerificationWizardPage />, { wrapper: Wrapper });
    await waitFor(() => expect((document.querySelector('input[type="tel"]') as HTMLInputElement).value.replace(/\D/g, '')).toMatch(/8022222222$/));
  });
  it('does not show the old document preview after a pristine file change', async () => {
    api.signed.mockImplementation(async (key: string) => 'https://media.example.invalid/' + key + '.jpg');
    api.draft.mockResolvedValue({ source: 'DRAFT', draftData: { ownerPhotoKey: 'old-file', currentStep: 4 } });
    render(<VerificationWizardPage />, { wrapper: Wrapper });
    await waitFor(() => expect(document.querySelector('img[src="https://media.example.invalid/old-file.jpg"]')).toBeTruthy());
    api.draft.mockResolvedValue({ source: 'DRAFT', draftData: { ownerPhotoKey: 'new-file', currentStep: 4 } });
    await act(async () => { await client.refetchQueries({ queryKey: ['verification'] }); });
    await waitFor(() => expect(document.querySelector('img[src="https://media.example.invalid/new-file.jpg"]')).toBeTruthy());
    expect(document.querySelector('img[src="https://media.example.invalid/old-file.jpg"]')).toBeNull();
  });

  it.each([null, { ownerLegalFirstName: 'Ada' }])('clears deleted evidence on a pristine refresh: %s', async (draftData) => {
    render(<VerificationWizardPage />, { wrapper: Wrapper }); await screen.findByDisplayValue('private-evidence-value');
    api.draft.mockResolvedValue({ source: 'EMPTY', draftData });
    await act(async () => { await client.refetchQueries({ queryKey: ['verification'] }); });
    await waitFor(() => expect(screen.queryByDisplayValue('private-evidence-value')).toBeNull());
  });

  it('updates a pristine stale draft when revalidation returns', async () => {
    const first = renderHook(() => useVerificationWizardResource(state.actorId, state.brandId), { wrapper: Wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true)); cleanup();
    const key = verificationWizardKey(state.actorId, state.brandId);
    client.setQueryData(key, client.getQueryData(key), { updatedAt: Date.now() - 190_000 });
    api.draft.mockResolvedValue({ source: 'DRAFT', draftData: { ownerLegalFirstName: 'Newer saved draft' } });
    render(<VerificationWizardPage />, { wrapper: Wrapper });
    expect(screen.getByDisplayValue('Ada')).toBeTruthy();
    await screen.findByDisplayValue('Newer saved draft');
  });

  it('paints the saved draft and refreshes verification on re-entry', async () => {
    render(<VerificationWizardPage />, { wrapper: Wrapper }); await screen.findByDisplayValue('Ada');
    cleanup(); render(<VerificationWizardPage />, { wrapper: Wrapper });
    expect(screen.getByDisplayValue('Ada')).toBeTruthy();
    await waitFor(() => expect(api.status).toHaveBeenCalledTimes(2));
  });
  it('reopens a cached pending application after the reviewer requests changes', async () => {
    const pending = { ...status(), verificationStatus: 'PENDING', canSubmit: false };
    client.setQueryData(verificationWizardKey(state.actorId, state.brandId), {
      status: pending, draft: { source: 'DRAFT', draftData: { ownerLegalFirstName: 'Ada' } },
      letter: { version: 1, title: 'Letter', body: 'Declaration' },
    });
    api.status.mockResolvedValue({ ...pending, verificationStatus: 'ADDITIONAL_INFO_REQUESTED',
      infoRequestMessage: 'Correct the registered business number',
      infoRequestedItems: [{ field: 'cacNumber', label: 'CAC number', message: 'Use the registered number' }] });
    render(<VerificationWizardPage />, { wrapper: Wrapper });
    await screen.findByText('Correct the registered business number');
    expect(screen.getByDisplayValue('Ada')).toBeTruthy();
  });

  it('opens the correction form with reviewer feedback from a cached pending workspace', async () => {
    const pending = { ...status(), verificationStatus: 'PENDING', canSubmit: false,
      verificationAttemptNumber: 1, cooldownRemainingDays: 0, attemptHistory: [] };
    client.setQueryData(['store', 'management', 'verification', state.actorId], pending);
    api.status.mockResolvedValue({ ...pending, verificationStatus: 'ADDITIONAL_INFO_REQUESTED',
      infoRequestMessage: 'Correct the registered business number',
      infoRequestedItems: [{ field: 'cacNumber', label: 'CAC number', message: 'Use the registered number' }] });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/studio/verification']}>
          <Routes>
            <Route path="/studio/verification" element={<StoreVerificationPage />} />
            <Route path="/studio/verification/apply" element={<VerificationWizardPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByText('Correct the registered business number');
    const buttons = screen.getAllByRole('button').filter(button => /requested updates|requested information|changes/i.test(button.textContent ?? ''));
    expect(buttons.length).toBeGreaterThan(0);
    fireEvent.click(buttons[0]);
    await screen.findByDisplayValue('Ada');
    expect(screen.getByText('Correct the registered business number')).toBeTruthy();
  });

  it('leaves the submitted confirmation when the reviewer now requires corrections', async () => {
    api.status.mockResolvedValue({ ...status(), verificationStatus: 'ADDITIONAL_INFO_REQUESTED' });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/studio/verification/submitted']}>
          <Routes>
            <Route path="/studio/verification/submitted" element={<VerificationSubmittedPage />} />
            <Route path="/studio/verification" element={<p>Current verification workspace</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByText('Current verification workspace');
    expect(api.status).toHaveBeenCalledWith('actor-a', { force: true });
  });

  it('keeps unsaved wizard input when background reads finish', async () => {
    render(<VerificationWizardPage />, { wrapper: Wrapper }); const firstName = await screen.findByDisplayValue('Ada');
    fireEvent.change(firstName, { target: { value: 'Ada edited' } });
    api.draft.mockResolvedValue({ source: 'DRAFT', draftData: { ownerLegalFirstName: 'Other server value' } });
    await act(async () => { await client.refetchQueries({ queryKey: ['verification'] }); });
    expect(screen.getByDisplayValue('Ada edited')).toBeTruthy();
  });
  it('blocks an initial failure and recovers with Retry', async () => {
    api.draft.mockRejectedValueOnce(new Error('offline')); render(<VerificationWizardPage />, { wrapper: Wrapper });
    await screen.findByRole('alert'); expect(screen.queryByDisplayValue('Ada')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry verification' })); await screen.findByDisplayValue('Ada');
  });
  it('does not retain the old form across an account/workspace change', async () => {
    const view = render(<VerificationWizardPage />, { wrapper: Wrapper }); await screen.findByDisplayValue('Ada');
    api.draft.mockImplementation(() => new Promise(() => {})); state.brandId = 'brand-b';
    view.rerender(<VerificationWizardPage />); expect(screen.queryByDisplayValue('Ada')).toBeNull();
    state.actorId = 'actor-b'; view.rerender(<VerificationWizardPage />); expect(screen.queryByDisplayValue('private-evidence-value')).toBeNull();
  });
  it('deduplicates concurrent observers and passes abort signals to every request', async () => {
    const first = renderHook(() => useVerificationWizardResource(state.actorId, state.brandId), { wrapper: Wrapper });
    renderHook(() => useVerificationWizardResource(state.actorId, state.brandId), { wrapper: Wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    expect(api.draft).toHaveBeenCalledTimes(1);
    expect(api.status).toHaveBeenCalledWith('actor-a', { force: true, signal: expect.any(AbortSignal) });
    expect(api.draft).toHaveBeenCalledWith('actor-a', { signal: expect.any(AbortSignal) });
    expect(api.letter).toHaveBeenCalledWith('actor-a', { signal: expect.any(AbortSignal) });
  });
  it('rejects a response from another workspace', async () => {
    api.status.mockResolvedValue({ ...status(), brandId: 'foreign-brand' });
    const hook = renderHook(() => useVerificationWizardResource(state.actorId, state.brandId), { wrapper: Wrapper });
    await waitFor(() => expect(hook.result.current.isError).toBe(true)); expect(hook.result.current.data).toBeUndefined();
  });
  it('never serializes verification documents or store contact settings to disk', async () => {
    const hook = renderHook(() => useVerificationWizardResource(state.actorId, state.brandId), { wrapper: Wrapper });
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    client.setQueryData(queryKeys.store.generalSettings(state.actorId, state.brandId), { contactEmail: 'private@example.invalid' });
    client.setQueryData(queryKeys.store.policies(state.actorId, state.brandId), { shippingRegions: ['NG'] });
    const snapshot = dehydrate(client, { shouldDehydrateQuery: shouldDehydrateWiezQuery });
    expect(snapshot.queries).toEqual([]);
    expect(PRIVATE_QUERY_ROOTS.has(verificationWizardKey(state.actorId, state.brandId)[0])).toBe(true);
    expect(PRIVATE_QUERY_ROOTS.has('store')).toBe(true);
  });
});

describe('Studio verification appointment entry points', () => {
  it('puts Appointment in checklist row 4 and keeps the progress stage and recommended button separate', async () => {
    api.status.mockResolvedValue({ ...status(), verificationStatus: 'PHYSICAL_PENDING', canSubmit: false });
    visitMine.mockResolvedValue({
      id: 'visit-fixture',
      status: 'SCHEDULE_CONFIRMED',
      mode: 'IN_PERSON',
      canRespond: false,
      selectedSlotAt: '2026-12-20T10:00:00.000Z',
      selectedSlotEndAt: '2026-12-20T11:00:00.000Z',
    });
    render(<StoreVerificationPage />, { wrapper: Wrapper });

    const appointment = await screen.findByRole('button', { name: 'Open your verification visit details' });
    const checklist = screen.getByRole('list', { name: 'Verification flow checklist' });
    const row = within(checklist).getAllByRole('listitem')[3];
    expect(within(row).getByText('4. Verification visit or video call')).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Open your verification visit details' })).toBe(appointment);
    expect(appointment.parentElement).toHaveClass('ml-auto', 'shrink-0');
    const visitStage = screen.getByText('Visit', { exact: true });
    expect(visitStage).toHaveClass('text-primary');
    expect(visitStage.previousElementSibling).toHaveClass('bg-tertiary', 'animate-pulse');
    expect(within(visitStage.parentElement!).queryByRole('button')).toBeNull();

    fireEvent.click(appointment);
    const dialog = screen.getByRole('dialog', { name: 'Visit schedule' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close schedule' }));
    fireEvent.click(screen.getByRole('button', { name: 'View appointment' }));
    expect(screen.getByRole('dialog', { name: 'Visit schedule' })).toBeTruthy();
  });

  it('does not show a visit trigger in the checklist when no visit is available', async () => {
    api.status.mockResolvedValue({ ...status(), verificationStatus: 'PHYSICAL_PENDING', canSubmit: false });
    render(<StoreVerificationPage />, { wrapper: Wrapper });

    const checklist = await screen.findByRole('list', { name: 'Verification flow checklist' });
    await waitFor(() => expect(visitMine).toHaveBeenCalledTimes(1));
    expect(within(checklist).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Studio verification routing', () => {
  const RoutedWrapper = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/studio/verification/apply']}>
        <Routes>
          <Route path="/studio/verification/apply" element={<VerificationWizardPage />} />
          <Route path="/studio/verification/submitted" element={<p>submitted page</p>} />
          <Route path="/studio/verification" element={<p>status workspace</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

  it('sends a submitted attempt to the submitted page instead of a locked empty wizard', async () => {
    api.status.mockImplementation(async () => ({ ...status(), verificationStatus: 'PENDING', canSubmit: false }));
    render(<RoutedWrapper />);
    expect(await screen.findByText('submitted page')).toBeTruthy();
    expect(screen.queryByText('Submission locked')).toBeNull();
  });

  it('returns Save draft to the status workspace and refreshes its cached status', async () => {
    client.setQueryData(['store', 'management', 'verification', state.actorId], status());
    client.setQueryData(['store', 'verification', 'hasDraft', state.actorId], false);
    render(<RoutedWrapper />);
    await screen.findByDisplayValue('Ada');
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('status workspace')).toBeTruthy();
    expect(client.getQueryState(['store', 'management', 'verification', state.actorId])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['store', 'verification', 'hasDraft', state.actorId])?.isInvalidated).toBe(true);
  });
});
