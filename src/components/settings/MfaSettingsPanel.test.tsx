import userEvent from '@testing-library/user-event';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MfaRecoveryPage from '@/pages/settings/MfaRecoveryPage';
import AdminMfaRecoveryPage from '@/pages/admin/AdminMfaRecoveryPage';
import { MfaSetupModal, MfaVerificationDialog, MfaSettingsPanel } from './MfaSettingsPanel';
import { SecurityMfaApi, type MfaStatus } from '@/api/SecurityMfaApi';
import { createPasskey, passkeyAvailability } from '@/auth/passkeys';
import { securityChallenges, SecurityVerificationError } from '@/auth/securityChallenge';
import { clearDashboardReadPromptDeferral, dashboardReadPromptDeferred } from '@/auth/dashboardReadPromptDeferral';
import { requestPhoneSessionVerification } from '@/auth/parentSessionBridge';
const routeSession = vi.hoisted(() => ({ token: null as string | null, identity:null as string|null, listeners:new Set<()=>void>(),refresh:vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: {}, getStoredAccessToken: () => routeSession.token, getApiSecurityIdentity:()=>routeSession.identity, subscribeAccessToken:(cb:()=>void)=>{routeSession.listeners.add(cb);return()=>routeSession.listeners.delete(cb);},refreshAccessToken:routeSession.refresh }));
vi.mock('react-redux', () => ({
  useSelector: (select: (state: { user: { profile: { id: string } } }) => unknown) =>
    select({ user: { profile: { id: '11111111-1111-4111-8111-111111111111' } } }),
}));
vi.mock('@/api/SecurityMfaApi', async original => ({ ...await original<typeof import('@/api/SecurityMfaApi')>(),
  SecurityMfaApi: { status: vi.fn(), recoveryStatus: vi.fn(), adminRecoveryQueue: vi.fn(), reviewRecovery: vi.fn(), requestRecovery: vi.fn(), requestAccountVerification: vi.fn(), requestEmail: vi.fn(), confirmEmail: vi.fn(), beginTotp: vi.fn(), confirmTotp: vi.fn(), regenerate: vi.fn(), beginPasskey: vi.fn(), confirmPasskey: vi.fn() } }));
vi.mock('@/auth/passkeys', () => ({ createPasskey: vi.fn(), passkeyAvailability: vi.fn() }));
vi.mock('@/auth/parentSessionBridge', () => ({ requestPhoneSessionVerification: vi.fn() }));
const status: MfaStatus = { factors: [{ id: 'old', kind: 'TOTP', label: 'My app', verifiedAt: '', createdAt: '' }],
  recoveryCodesRemaining: 2, readVerificationSeconds: 300, setup: { hasPassword: true, emailVerified: true },
  passkeys: { webConfigured: true, androidConfigured: true } };
beforeEach(() => {
  routeSession.token = null; routeSession.identity=null;
  vi.resetAllMocks(); routeSession.refresh.mockResolvedValue(null); vi.mocked(SecurityMfaApi.status).mockResolvedValue(status);
  vi.mocked(passkeyAvailability).mockResolvedValue({ available: true, message: null });
  vi.mocked(SecurityMfaApi.beginPasskey).mockResolvedValue({ challengeId: 'setup', options: {} as never, expiresInSeconds: 300 });
  vi.mocked(createPasskey).mockResolvedValue({ id: 'credential' } as never);
  vi.mocked(SecurityMfaApi.confirmPasskey).mockResolvedValue({ recoveryCodes: ['PRIVATE-BACKUP'] });
});
function open() {
  const onClose = vi.fn(), onDone = vi.fn();
  render(<MemoryRouter><MfaSetupModal mode={{ kind: 'passkey' }} isCurrent={() => true} onClose={onClose} onDone={onDone} /></MemoryRouter>);
  return { onClose, onDone };
}
async function prepare() {
  await screen.findByLabelText('Passkey name');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continue securely' })).not.toBeDisabled());
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'current-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue securely' }));
  await screen.findByRole('button', { name: 'Create passkey' });
}
describe('passkey setup screens', () => {
  it('guides passwordless accounts to first-password setup instead of password reset', async () => {
    vi.mocked(SecurityMfaApi.status).mockResolvedValue({
      ...status, factors: [], setup: { hasPassword: false, emailVerified: true },
    });
    open();
    await waitFor(() => expect(screen.getByText('Create a password with email code')).toBeVisible());
    expect(screen.queryByRole('link', { name: /set or reset your password/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
    expect(SecurityMfaApi.beginPasskey).not.toHaveBeenCalled();
  });

  it('explains unsupported environments and leaves other methods unchanged', async () => {
    vi.mocked(passkeyAvailability).mockResolvedValue({ available: false, message: 'Use an authenticator app on this device.' });
    open(); await screen.findByText('Use an authenticator app on this device.');
    expect(screen.getByRole('button', { name: 'Continue securely' })).toBeDisabled();
    expect(SecurityMfaApi.beginPasskey).not.toHaveBeenCalled();
  });
  it('shows an explicit system-prompt action and supports retry after user cancellation', async () => {
    open(); await prepare(); expect(createPasskey).not.toHaveBeenCalled();
    vi.mocked(createPasskey).mockRejectedValueOnce(new SecurityVerificationError('The passkey prompt was cancelled. Choose another method or try again.'));
    fireEvent.click(screen.getByRole('button', { name: 'Create passkey' }));
    await screen.findByText('The passkey prompt was cancelled. Choose another method or try again.');
    expect(screen.getByRole('button', { name: 'Create passkey' })).not.toBeDisabled();
    expect(SecurityMfaApi.confirmPasskey).not.toHaveBeenCalled();
  });
  it('keeps confirmation retry separate from creation and warns before losing unsaved recovery codes', async () => {
    const { onClose, onDone } = open(); await prepare();
    vi.mocked(SecurityMfaApi.confirmPasskey).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ recoveryCodes: ['PRIVATE-BACKUP'] });
    fireEvent.click(screen.getByRole('button', { name: 'Create passkey' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry passkey confirmation' }));
    await screen.findByText('PRIVATE-BACKUP');
    expect(createPasskey).toHaveBeenCalledOnce(); expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Close$/ })).not.toBeInTheDocument();
    screen.getByRole('button', { name: 'Close modal' }).focus();
    await userEvent.setup().keyboard('{Enter}');
    expect(await screen.findByRole('button', { name: 'Keep codes open' })).toBeVisible(); expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Keep codes open' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledOnce(); expect(onClose).not.toHaveBeenCalled();
  });
});

describe('phone-first Studio verification screen', () => {
  const show = async () => {
    render(<MemoryRouter><MfaVerificationDialog /></MemoryRouter>);
    let result!: ReturnType<typeof securityChallenges.request>;
    await act(async () => {
      result = securityChallenges.request({ code: 'PARENT_SESSION_VERIFICATION_REQUIRED', sensitivity: 'SENSITIVE_READ',
        parentSessionId: '11111111-1111-4111-8111-111111111111', deadline: performance.now() + 300_000,
        review: { title: 'Verify the phone' } }, 'child', () => 'child');
      void result.catch(() => undefined);
    });
    return { result };
  };
  it('offers phone verification, explains failure and retries without loading child MFA methods', async () => {
    vi.mocked(requestPhoneSessionVerification).mockRejectedValueOnce(new Error('Phone verification timed out. Retry when ready.')).mockResolvedValueOnce();
    const { result } = await show();
    await waitFor(() => expect(screen.getByText(/Verifying this Studio session cannot unlock your phone/)).toBeVisible());
    expect(SecurityMfaApi.status).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Verify on this phone' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('timed out');
    fireEvent.click(screen.getByRole('button', { name: 'Verify on this phone' }));
    await expect(result).resolves.toEqual({ actionProof: null });
  });
  it('cancels a pending host request when the dialog is closed', async () => {
    let signal!: AbortSignal;
    vi.mocked(requestPhoneSessionVerification).mockImplementation((_parent, value) => {
      signal = value; return new Promise(() => undefined);
    });
    const { result } = await show();
    const cancelled = expect(result).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    fireEvent.click(screen.getByRole('button', { name: 'Verify on this phone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel verification' }));
    await cancelled; await waitFor(() => expect(signal.aborted).toBe(true));
  });
});

describe('manage verification modal layout and keyboard', () => {
  it.each([320, 390, 1024])('keeps the method and email controls responsive and keyboard-operable at %i px', async (width) => {
    const oldWidth=window.innerWidth;
    Object.defineProperty(window,'innerWidth',{configurable:true,value:width});
    vi.mocked(SecurityMfaApi.status).mockResolvedValue({...status,setup:{hasPassword:true,emailVerified:false}});
    vi.mocked(SecurityMfaApi.requestAccountVerification).mockResolvedValue(undefined as never);
    const user=userEvent.setup();
    const change=vi.fn(), close=vi.fn();
    const mounted=render(<MemoryRouter><MfaSetupModal mode={{kind:'add'}} isCurrent={() => true} onClose={close} onMethodChange={change} /></MemoryRouter>);
    try {
      const method=await screen.findByRole('group',{name:'Set up verification'});
      const actions=screen.getByRole('group',{name:'Verify account email'});
      expect(method).toHaveClass('grid','grid-cols-2');
      expect(actions).toHaveClass('grid-cols-1','min-[480px]:grid-cols-2');
      const app=screen.getByRole('button',{name:'Authenticator app'});
      const passkey=screen.getByRole('button',{name:'Passkey'});
      const send=screen.getByRole('button',{name:'Send verification link'});
      const check=screen.getByRole('button',{name:/I verified my email/});
      expect(app).toHaveAttribute('aria-pressed','true');
      expect(passkey).toHaveAttribute('aria-pressed','false');
      for (const action of [app,passkey,send,check]) expect(action).toHaveClass('min-w-0','whitespace-normal');
      await waitFor(() => expect(passkey).toBeEnabled());
      app.focus();
      await user.tab();
      expect(passkey).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(change).toHaveBeenCalledWith('passkey');
      send.focus();
      await user.keyboard('{Enter}');
      expect(await screen.findByText(/Check your inbox/)).toBeInTheDocument();
      expect(SecurityMfaApi.requestAccountVerification).toHaveBeenCalledTimes(1);
      check.focus();
      await user.keyboard('{Enter}');
      expect(SecurityMfaApi.status).toHaveBeenCalledTimes(2);
      const closeButton=screen.getByRole('button',{name:/^Close$/});
      expect(closeButton.parentElement).toHaveClass('justify-end');
      closeButton.focus();
      await user.keyboard('{Enter}');
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
      Object.defineProperty(window,'innerWidth',{configurable:true,value:oldWidth});
    }
  });
});

describe('keyboard submission and recovery code download', () => {
  it('submits password, email code and authenticator code by Enter once per stage', async () => {
    const user = userEvent.setup();
    vi.mocked(SecurityMfaApi.status).mockResolvedValue({ ...status, factors: [] });
    let completeEmailRequest!: (value: Awaited<ReturnType<typeof SecurityMfaApi.requestEmail>>) => void;
    vi.mocked(SecurityMfaApi.requestEmail).mockImplementation(() => new Promise(resolve => { completeEmailRequest = resolve; }));
    vi.mocked(SecurityMfaApi.confirmEmail).mockResolvedValue({ enrollmentProof: 'synthetic-proof' });
    vi.mocked(SecurityMfaApi.beginTotp).mockResolvedValue({ factorId: 'fixture', secret: 'SYNTHETIC', uri: 'otpauth://totp/fixture', expiresInSeconds: 300 });
    vi.mocked(SecurityMfaApi.confirmTotp).mockResolvedValue({ recoveryCodes: ['SYNTHETIC-A'] });
    render(<MemoryRouter><MfaSetupModal mode={{ kind: 'add' }} isCurrent={() => true} onClose={vi.fn()} /></MemoryRouter>);
    const password = await screen.findByLabelText('Current password');
    await user.type(password, 'fixture-password{Enter}{Enter}');
    expect(SecurityMfaApi.requestEmail).toHaveBeenCalledOnce();
    await act(async () => completeEmailRequest({ challengeId: 'email-fixture', expiresInSeconds: 300 }));
    const email = await screen.findByLabelText('Email code');
    expect(email.closest('form')?.querySelector('button[type="submit"]')).toHaveTextContent('Confirm code');
    await user.type(email, '12345678{Enter}');
    expect(SecurityMfaApi.confirmEmail).toHaveBeenCalledOnce();
    expect(SecurityMfaApi.beginTotp).toHaveBeenCalledOnce();
    await user.type(await screen.findByLabelText('Authenticator code'), '123456{Enter}');
    expect(SecurityMfaApi.confirmTotp).toHaveBeenCalledOnce();
    await screen.findByRole('button', { name: 'Download recovery codes' });
    const acknowledgement = screen.getByRole('checkbox');
    acknowledgement.focus();
    await user.keyboard('{Enter}');
    expect(acknowledgement).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    expect(SecurityMfaApi.regenerate).not.toHaveBeenCalled();
  });

  it('does not replace recovery codes on implicit password Enter', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><MfaSetupModal mode={{ kind: 'regenerate' }} isCurrent={() => true} onClose={vi.fn()} /></MemoryRouter>);
    await user.type(await screen.findByLabelText('Current password'), 'fixture-password{Enter}');
    expect(SecurityMfaApi.regenerate).not.toHaveBeenCalled();
  });

  it('downloads one private text file only on demand and does not acknowledge it', async () => {
    const { onDone } = open();
    await prepare();
    fireEvent.click(screen.getByRole('button', { name: 'Create passkey' }));
    const button = await screen.findByRole('button', { name: 'Download recovery codes' });
    class DownloadURL extends URL {
      static createObjectURL = vi.fn(() => 'blob:fixture');
      static revokeObjectURL = vi.fn();
    }
    vi.stubGlobal('URL', DownloadURL);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('ARU Recovery Codes.txt');
      expect(this.getAttribute('href')).toBe('blob:fixture');
    });
    try {
      expect(DownloadURL.createObjectURL).not.toHaveBeenCalled();
      vi.useFakeTimers();
      fireEvent.click(button);
      expect(DownloadURL.createObjectURL).toHaveBeenCalledOnce();
      expect(click).toHaveBeenCalledOnce();
      vi.advanceTimersByTime(1000);
      expect(DownloadURL.revokeObjectURL).toHaveBeenCalledWith('blob:fixture');
      expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
      expect(onDone).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});

it('immediately shows a pending verification send, blocks repeat clicks and reports success or failure', async () => {
  vi.mocked(SecurityMfaApi.status).mockResolvedValue({...status, setup:{hasPassword:true,emailVerified:false}});
  let finish = () => {};
  vi.mocked(SecurityMfaApi.requestAccountVerification).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve(undefined as never);
  }));
  open();
  const send=await screen.findByRole('button',{name:'Send verification link'});
  // Wait for the real modal entry animation before interacting; the DOM can
  // exist while the panel is still transparent. Pending feedback must then
  // be visible immediately, without waiting for the request.
  await waitFor(() => expect(send).toBeVisible());
  fireEvent.click(send);
  expect(screen.getByText('Sending verification link…')).toBeVisible();
  expect(send).toHaveAttribute('aria-busy','true');
  expect(send).toBeDisabled();
  fireEvent.click(send);
  expect(SecurityMfaApi.requestAccountVerification).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  expect(await screen.findByText(/Check your inbox/)).toBeVisible();
  expect(send).toBeEnabled();
  vi.mocked(SecurityMfaApi.requestAccountVerification).mockRejectedValueOnce(new Error('offline'));
  fireEvent.click(send);
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(send).toBeEnabled();
});

describe('recovery actions layout and keyboard interaction', () => {
  const signedIn = () => {
    routeSession.token = 'fixture.' + btoa(JSON.stringify({
      sub: '11111111-1111-4111-8111-111111111111', sid: '22222222-2222-4222-8222-222222222222',
      authVersion: 0, role: 'Admin',
    })).replace(/=+$/, '') + '.fixture';
  };
  it.each([320, 390, 1024])('groups request and refresh together without shifting the pending action at %i px', async width => {
    vi.stubGlobal('innerWidth', width);
    signedIn();
    vi.mocked(SecurityMfaApi.recoveryStatus).mockResolvedValue({ request: null });
    let finish!: () => void;
    vi.mocked(SecurityMfaApi.requestRecovery).mockImplementation(() => new Promise(resolve => {
      finish = () => resolve({ request: null });
    }));
    try {
      render(<MemoryRouter><MfaRecoveryPage /></MemoryRouter>);
      const request = await screen.findByRole('button', { name: 'Request support review' });
      const refresh = screen.getByRole('button', { name: 'Refresh recovery status' });
      const actions = screen.getByRole('group', { name: 'Recovery actions' });
      expect(actions).toHaveClass('flex-wrap', 'items-center');
      expect(actions).toContainElement(request);
      expect(actions).toContainElement(refresh);
      expect(request).toHaveClass('min-h-11', 'whitespace-normal');
      fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'fixture-password' } });
      const note = screen.getByLabelText('Recovery information');
      fireEvent.change(note, { target: { value: 'Synthetic account recovery request' } });
      const user = userEvent.setup();
      note.focus();
      await user.keyboard('{Enter}');
      expect(SecurityMfaApi.requestRecovery).not.toHaveBeenCalled();
      request.focus();
      await user.keyboard('{Enter}');
      expect(request).toHaveAttribute('aria-busy', 'true');
      expect(refresh).toBeDisabled();
      fireEvent.click(request);
      expect(SecurityMfaApi.requestRecovery).toHaveBeenCalledOnce();
      await act(async () => finish());
      expect(refresh).toBeEnabled();
    } finally { vi.unstubAllGlobals(); }
  });

  it('puts refresh and cancel on the same action row for a pending request', async () => {
    signedIn();
    vi.mocked(SecurityMfaApi.recoveryStatus).mockResolvedValue({
      request: { id: 'fixture-pending', status: 'PENDING_REVIEW', expiresAt: '2099-01-01T00:00:00Z',
        reason: 'Synthetic recovery request', approvals: 0, requiredApprovals: 2 } as never,
    });
    render(<MemoryRouter><MfaRecoveryPage /></MemoryRouter>);
    const cancel = await screen.findByRole('button', { name: 'Cancel recovery request' });
    const row = screen.getByRole('group', { name: 'Recovery actions' });
    expect(row).toContainElement(cancel);
    expect(row).toContainElement(screen.getByRole('button', { name: 'Refresh recovery status' }));
    expect(screen.queryByRole('button', { name: 'Request support review' })).not.toBeInTheDocument();
    expect(SecurityMfaApi.requestRecovery).not.toHaveBeenCalled();
  });

  it('keeps reviewer choices and navigation in compact wrapping rows without applying a decision', async () => {
    signedIn();
    vi.mocked(SecurityMfaApi.adminRecoveryQueue).mockResolvedValue({
      items: [{ id: 'fixture-review', userId: 'synthetic-requester', status: 'PENDING_REVIEW', revision: 1,
        user: { username: 'Fixture' }, reason: 'Synthetic account recovery request',
        expiresAt: '2099-01-01T00:00:00Z', reviews: [] } as never], nextCursor: 'page2',
    });
    render(<MemoryRouter><AdminMfaRecoveryPage /></MemoryRouter>);
    const decisions = await screen.findByRole('group', { name: 'Review decision' });
    expect(decisions).toHaveClass('flex-wrap', 'items-center');
    const approval = screen.getByRole('button', { name: 'Approve this review' });
    approval.focus();
    await userEvent.setup().keyboard('{Enter}');
    expect(approval).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(SecurityMfaApi.reviewRecovery).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Recovery review navigation' })).toHaveClass('flex-wrap', 'items-center');
  });
});

it('closes a Dashboard read verification on explicit cancel and defers late prompts', async () => {
  render(<MemoryRouter initialEntries={['/admin']}><MfaVerificationDialog /></MemoryRouter>);
  let result!: ReturnType<typeof securityChallenges.request>;
  try {
    await act(async () => {
      result = securityChallenges.request({ code: 'STEP_UP_REQUIRED', sensitivity: 'SENSITIVE_READ', challengeId: 'read-fixture',
        deadline: performance.now() + 300_000, review: { title: 'Dashboard read' } }, 'dashboard-session', () => 'dashboard-session');
      void result.catch(() => undefined);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel verification' }));
    await expect(result).rejects.toThrow('Verification cancelled.');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(dashboardReadPromptDeferred('dashboard-session')).toBe(true);
    expect(dashboardReadPromptDeferred('other-session')).toBe(false);
  } finally { clearDashboardReadPromptDeferral('dashboard-session'); }
});

it('loads verification method status only after restoring the expected signed-in actor',async()=>{
  const actor='11111111-1111-4111-8111-111111111111';
  const sid='22222222-2222-4222-8222-222222222222';
  routeSession.refresh.mockImplementationOnce(async()=>{
    routeSession.token=['header',btoa(JSON.stringify({sub:actor,sid,authVersion:1,role:'User'})).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_'),'sig'].join('.');
    routeSession.identity=`${actor}:${sid}:1:User`;
    routeSession.listeners.forEach(cb=>cb());
    return routeSession.token;
  });
  render(<MemoryRouter><MfaSettingsPanel actorId={actor}/></MemoryRouter>);
  expect(await screen.findByText('My app')).toBeVisible();
  expect(SecurityMfaApi.status).toHaveBeenCalledWith(expect.any(AbortSignal),`${actor}:${sid}:1:User`);
});
