import { useBoundSecurityAuthority } from '@/auth/useBoundSecurityAuthority';
import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SecurityMfaApi, mfaErrorMessage, type MfaStatus } from '@/api/SecurityMfaApi';
import { getStoredAccessToken } from '@/api/httpClient';
import { securityChallenges, securityIdentityFromToken, type SecurityPrompt } from '@/auth/securityChallenge';
import { deferDashboardReadPrompt } from '@/auth/dashboardReadPromptDeferral';
import { clearMfaEnrollmentDeferral, deferMfaEnrollmentPrompt } from '@/auth/mfaEnrollmentDeferral';
import { useMfaJourney, type MfaJourneyMode } from '@/auth/useMfaJourney';
import { useMfaVerification } from '@/auth/useMfaVerification';
import { usePasskeySupport } from '@/auth/usePasskeySupport';
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose';
import Button from '@/components/ui/Button';
import TextField from '@/components/forms/TextField';
import Modal from '@/components/ui/Modal';
import { SettingsSectionHeading } from './SettingsSectionHeading';
import { formatMoney } from '@/utils/moneyFormatting';
import { requestPhoneSessionVerification } from '@/auth/parentSessionBridge';

const identity = () => securityIdentityFromToken(getStoredAccessToken(), value => atob(value));

/** Show an authenticator key in groups of four characters; copying uses the raw key. */
export function groupSetupKey(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

function MfaSetupContent({ mode, flow, onDone, onMethodChange }: {
  mode: MfaJourneyMode; flow: ReturnType<typeof useMfaJourney>; onDone: () => void;
  onMethodChange?: (kind: 'add' | 'passkey') => void;
}) {
  const [copyError, setCopyError] = useState('');
  const [keyCopy, setKeyCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [downloadError, setDownloadError] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const verificationRequest = useRef(false);
  const sendVerification = async () => {
    if (flow.busy || verificationRequest.current) return;
    verificationRequest.current = true;
    setSendingVerification(true);
    try { await flow.requestAccountVerification(); }
    finally { verificationRequest.current = false; setSendingVerification(false); }
  };
  const blocked = flow.step === 'password' && (!flow.status?.setup?.hasPassword || !flow.status?.setup?.emailVerified);
  const submitDisabled = flow.busy || flow.expired || (mode.kind === 'passkey' && !flow.passkeySupport.available);
  const acceptsEnter = flow.step === 'email' || flow.step === 'authenticator' ||
    (flow.step === 'password' && mode.kind !== 'regenerate' && mode.kind !== 'remove');
  const downloadCodes = () => {
    if (flow.step !== 'codes' || flow.codes.length === 0) return;
    try {
      const url = URL.createObjectURL(new Blob([flow.codes.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = 'ARU Recovery Codes.txt';
        document.body.appendChild(link);
        try { link.click(); } finally { link.remove(); }
        setDownloadError('');
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setDownloadError('Download is unavailable. Copy the codes or save them manually.');
    }
  };
  return <form className="space-y-4 break-words" aria-busy={flow.busy} onSubmit={event => {
    event.preventDefault();
    if (acceptsEnter && !blocked && !submitDisabled) void flow.submit();
  }}>
    <p>MFA means multi-factor authentication: an extra proof of identity beyond your password.</p>
    {flow.step === 'loading' ? <><p role="status">Loading your verification methods…</p>{flow.error && <Button type="button" onClick={() => void flow.reload()}>Retry loading</Button>}</> : null}
    {flow.step === 'password' ? <>
      {onMethodChange ? <div role="group" aria-label="Set up verification" className="grid grid-cols-2 items-stretch gap-2">
        <Button type="button" size="sm" aria-pressed={mode.kind === 'add'} className="min-h-11 min-w-0 whitespace-normal text-center [overflow-wrap:anywhere]" variant={mode.kind === 'add' ? 'brand' : 'secondary'} disabled={flow.busy} onClick={() => onMethodChange('add')}>Authenticator app</Button>
        <Button type="button" size="sm" aria-pressed={mode.kind === 'passkey'} className="min-h-11 min-w-0 whitespace-normal text-center [overflow-wrap:anywhere]" variant={mode.kind === 'passkey' ? 'brand' : 'secondary'} disabled={flow.busy || !flow.passkeySupport.available} onClick={() => onMethodChange('passkey')}>Passkey</Button>
      </div> : null}
      {mode.kind === 'passkey' || onMethodChange ? <p role="status">{flow.passkeySupport.checking ? 'Checking passkey support…' : flow.passkeySupport.message}</p> : null}
      {mode.kind === 'passkey' ? <>
        <p>Your device or password manager will ask you to create a passkey. ARU never receives your fingerprint, face or device PIN.</p>
        <TextField id="mfa-passkey-label" name="passkey-label" label="Passkey name" aria-label="Passkey name" autoComplete="off" value={flow.passkeyLabel} maxLength={80} onChange={event => flow.setPasskeyLabel(event.target.value)} />
      </> : null}
      {mode.kind === 'replace' ? <p>Your current authenticator stays active until the replacement is confirmed.</p> : null}
      {mode.kind === 'remove' ? <p>Remove this selected method? You must keep at least one verified method. You will verify this exact change before it is applied.</p> : null}
      {mode.kind === 'regenerate' ? <p>All previous recovery codes will stop working. You will verify this exact change before new codes are created.</p> : null}
      {!flow.status?.setup?.hasPassword ? <div>
        <p>Set a password before managing verification. If you joined with Google and never set a password, the password-reset form cannot set your first password.</p>
        <p>Close this dialog and sign out when you’re ready. On Sign in, enter your account email, choose <strong>Email me a sign-in code instead</strong>, then choose <strong>Create a password with email code</strong>. Set your password, sign in again, and return here to set up verification.</p>
      </div> : null}
      {!flow.status?.setup?.emailVerified ? <div className="space-y-2">
        <p>Verify your account email before starting setup.</p>
        <div role="group" aria-label="Verify account email" className="grid grid-cols-1 items-stretch gap-2 min-[480px]:grid-cols-2">
          <Button type="button" size="sm" className="min-h-11 min-w-0 whitespace-normal text-center [overflow-wrap:anywhere]" variant="brand" disabled={flow.busy || sendingVerification} loading={sendingVerification} onClick={() => void sendVerification()}>Send verification link</Button>
          <Button type="button" size="sm" className="min-h-11 min-w-0 whitespace-normal text-center [overflow-wrap:anywhere]" variant="link" disabled={flow.busy} onClick={() => void flow.reload()}>I verified my email — check again</Button>
        </div>
        {sendingVerification ? <p role="status" className="text-sm">Sending verification link…</p> : null}
        {!sendingVerification && flow.verificationEmailSent ? <p role="status" className="text-sm text-[var(--wiez-text-secondary)]">Check your inbox and open the verification link. Then return here and check again.</p> : null}
      </div> : null}
      {!blocked ? <TextField id="mfa-current-password" label="Current password" aria-label="Current password" autoComplete="current-password" type="password" value={flow.password} maxLength={1024} onChange={event => flow.setPassword(event.target.value)} /> : null}
    </> : null}
    {flow.step === 'email' ? <>
      <p>Enter the eight-digit code sent to your verified account email. Delivery can take a moment.</p>
      <TextField id="mfa-email-code" label="Email code" aria-label="Email code" inputMode="numeric" autoComplete="one-time-code" value={flow.code} maxLength={8} onChange={event => flow.setCode(event.target.value.replace(/\D/g, ''))} />
      <Button type="button" variant="secondary" disabled={flow.busy || flow.expired} onClick={() => void flow.resend()}>Request another email code</Button>
    </> : null}
    {flow.step === 'authenticator' && flow.setup ? <>
      <p>Scan this QR code in an authenticator app, or enter the setup key manually. On this phone, open the app directly or copy the key. Keep this key private.</p>
      <div className="w-fit bg-white p-3"><QRCodeSVG value={flow.setup.uri} size={180} title="Authenticator setup QR code" /></div>
      {/* The key itself is the copy control: a copy icon, ARU purple so it reads as
          clickable, grouped in fours for reading; a tap copies the raw key. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" data-setup-key="" aria-label="Copy setup key"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-left font-mono text-base font-semibold tracking-wider break-all underline decoration-dotted underline-offset-4 text-[color:var(--wiez-text-title,var(--wiez-action-brand))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)]"
          onClick={async () => {
            try { await navigator.clipboard.writeText(flow.setup?.secret ?? ''); setKeyCopy('copied'); }
            catch { setKeyCopy('failed'); }
          }}>
          <span aria-hidden="true" className="no-underline">📋</span>
          <span className="select-all">{groupSetupKey(flow.setup.secret)}</span>
        </button>
        <a href={flow.setup.uri} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 text-[color:var(--wiez-text-title,var(--wiez-action-brand))]">Open in authenticator app</a>
      </div>
      {keyCopy === 'copied' ? <p role="status">Copied. Paste it into your authenticator app as a setup key.</p> : null}
      {keyCopy === 'failed' ? <p role="alert">Copy is unavailable here. Type the key into your authenticator app, or use Open in authenticator app.</p> : null}
      <TextField id="mfa-totp-code" label="Authenticator code" aria-label="Authenticator code" inputMode="numeric" autoComplete="one-time-code" value={flow.code} maxLength={6} onChange={event => flow.setCode(event.target.value.replace(/\D/g, ''))} />
    </> : null}
    {flow.step === 'passkey' ? <>
      <p>{flow.passkeyResponse ? 'Your passkey was created on your device. Confirm it with ARU to finish setup. If the connection failed, retry confirmation without creating another passkey.' : 'Ready to create your passkey. Press Create passkey to open the secure system prompt. Cancelling keeps your existing methods unchanged.'}</p>
      {flow.busy ? <p role="status">{flow.passkeyResponse ? 'Confirming your passkey with ARU…' : 'Complete or cancel the passkey prompt on your device…'}</p> : null}
    </> : null}
    {flow.remainingSeconds !== null ? <p role="status">{flow.expired ? 'This setup has expired. Close it and start again.' : `Setup expires in ${flow.remainingSeconds} seconds.`}</p> : null}
    {flow.step === 'codes' ? <>
      <p>Save these codes somewhere private before continuing. Each works once. ARU cannot show them again.</p>
      <div className="select-text space-y-2 font-mono">{flow.codes.map(code => <p className="break-all" key={code}>{code}</p>)}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="brand" className="min-h-11" onClick={downloadCodes}>Download recovery codes</Button>
        <Button type="button" variant="secondary" className="min-h-11" onClick={async () => {
          try { await navigator.clipboard.writeText(flow.codes.join('\n')); setCopyError(''); }
          catch { setCopyError('Copy is unavailable. Select and save the codes manually.'); }
        }}>Copy recovery codes</Button>
      </div>
      {downloadError ? <p role="alert">{downloadError}</p> : null}
      {copyError ? <p role="alert">{copyError}</p> : null}
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={flow.saved} onChange={event => flow.setSaved(event.target.checked)} /><span>I saved my recovery codes somewhere private.</span></label>
    </> : null}
    {flow.step === 'complete' ? <p role="status">{mode.kind === 'recover' ? 'Recovery completed. Earlier methods, recovery codes and other sessions were retired.' : 'Your verification methods are updated. Existing recovery codes remain valid unless you replaced them.'}</p> : null}
    {flow.step === 'recovery-status' ? <p role="status">The confirmation response was interrupted. Check the recovery status without sending another code.</p> : null}
    {flow.recoveryCodesUnavailable ? <p role="status">Your replacement is active. The one-time codes cannot be shown again. In Account Security, choose Replace recovery codes, verify with the new authenticator, and save the new codes privately.</p> : null}
    {flow.error ? <p role="alert" className="text-rose-600 dark:text-rose-300">{flow.error}</p> : null}
    {flow.step === 'codes' || flow.step === 'complete' ? <Button type="button" disabled={flow.step === 'codes' && !flow.saved} onClick={onDone}>Done</Button> :
      flow.step === 'recovery-status' ? <Button type="button" disabled={flow.busy} onClick={() => void flow.checkRecoveryStatus()}>Check recovery status</Button> :
      flow.step !== 'loading' && !blocked ? <Button type={acceptsEnter ? 'submit' : 'button'} className="min-h-11" loading={flow.busy} disabled={submitDisabled} onClick={acceptsEnter ? undefined : () => void flow.submit()}>{flow.step === 'password' ? 'Continue securely' : flow.step === 'passkey' ? flow.passkeyResponse ? 'Retry passkey confirmation' : 'Create passkey' : 'Confirm code'}</Button> : null}
  </form>;
}

export function MfaSetupModal({ mode, isCurrent, onClose, onDone, onMethodChange }: {
  mode: MfaJourneyMode; isCurrent: () => boolean; onClose: () => void;
  onDone?: () => void;
  onMethodChange?: (kind: 'add' | 'passkey') => void;
}) {
  const flow = useMfaJourney(mode, isCurrent);
  const unsaved = flow.step === 'codes' && !flow.saved;
  const [warning, setWarning] = useState(false);
  const close = () => { if (unsaved) setWarning(true); else onClose(); };
  useEffect(() => {
    if (!unsaved) return;
    const leave = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [unsaved]);
  useOverlayBackClose(true, close);
  return <Modal open onClose={close} title="Manage verification" size="sm">
    <MfaSetupContent mode={mode} flow={flow} onDone={onDone ?? onClose} onMethodChange={onMethodChange} />
    {warning ? <div role="alert" className="mt-4 space-y-3">
      <p>Save your recovery codes before closing. ARU cannot show them again. If you leave without saving, you can replace them later in security settings.</p>
      <div className="flex flex-wrap gap-3"><Button variant="secondary" onClick={() => setWarning(false)}>Keep codes open</Button><Button variant="danger" onClick={onClose}>Close without saving</Button></div>
    </div> : null}
    {flow.step !== 'codes' && flow.step !== 'complete' ? <div className="mt-5 flex justify-end border-t border-[var(--border-default)] pt-3">
      <Button type="button" size="sm" className="min-h-11" variant="secondary" onClick={close}>Close</Button>
    </div> : null}
  </Modal>;
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return <div className="flex items-baseline justify-between gap-3">
    <dt className="text-[color:var(--wiez-text-secondary)]">{label}</dt>
    <dd className="text-right font-semibold tabular-nums text-[color:var(--wiez-text-title)]">{value}</dd>
  </div>;
}

function MfaVerifyContent({ prompt }: { prompt: SecurityPrompt }) {
  const navigate = useNavigate();
  const flow = useMfaVerification(prompt);
  const review = prompt.challenge.review;
  const submitDisabled = flow.busy || (flow.method === 'passkey' ? !flow.passkeyOptions || !flow.passkeySupport.available : !flow.code);
  return <form className="space-y-4 break-words" aria-busy={flow.busy} onSubmit={event => {
    event.preventDefault();
    if (flow.method !== 'passkey' && !submitDisabled) void flow.submit();
  }}>
    <p>{review.title}</p>
    {review.plan || review.amountNgn || review.monthlyPriceNgn || review.accountEnding ? (
      // Laid out like a receipt: what it is on the left, its value on the same row at the right.
      <dl className="space-y-1.5 rounded-2xl bg-[color:var(--surface-secondary,transparent)] p-3 text-sm" data-verify-receipt="">
        {review.plan ? <ReceiptRow label="Plan" value={review.plan.replaceAll('_', ' ')} /> : null}
        {review.amountNgn ? <ReceiptRow label="Amount" value={`${formatMoney(Number(review.amountNgn))} ${review.paymentTiming === 'renewal' ? 'at renewal' : 'now'}`} /> : null}
        {review.monthlyPriceNgn ? <ReceiptRow label="Renews" value={`${formatMoney(Number(review.monthlyPriceNgn))} monthly`} /> : null}
        {review.accountEnding ? <ReceiptRow label="Bank account" value={`ending ${review.accountEnding}`} /> : null}
      </dl>
    ) : null}
    <p>{prompt.challenge.sensitivity === 'CRITICAL_CHANGE' ? 'This verification approves only this exact action once.' : 'Verification allows sensitive viewing for five minutes.'}</p>
    {!flow.status ? <><p role="status">Loading your methods…</p>{flow.error ? <Button type="button" onClick={() => void flow.reload()}>Retry loading</Button> : null}</> : <>
      <div className="flex flex-wrap gap-3" role="group" aria-label="Verification method">
        {flow.status.factors.some(factor => factor.kind === 'TOTP') ? <Button type="button" variant={flow.method === 'totp' ? 'brand' : 'secondary'} disabled={flow.busy} onClick={() => flow.setMethod('totp')}>Authenticator app</Button> : null}
        {flow.status.recoveryCodesRemaining > 0 ? <Button type="button" variant={flow.method === 'recovery' ? 'brand' : 'secondary'} disabled={flow.busy} onClick={() => flow.setMethod('recovery')}>Recovery code</Button> : null}
        {flow.status.factors.some(factor => factor.kind === 'PASSKEY') ? <Button type="button" variant={flow.method === 'passkey' ? 'brand' : 'secondary'} disabled={flow.busy || !flow.passkeySupport.available} onClick={() => void flow.preparePasskey()}>Prepare passkey</Button> : null}
      </div>
      {flow.status.factors.some(factor => factor.kind === 'PASSKEY') ? <p role="status">{flow.passkeySupport.checking ? 'Checking passkey support…' : flow.passkeySupport.message}</p> : null}
      {flow.method === 'passkey' ? <p>{flow.passkeyOptions ? 'Press Use passkey to open the secure system prompt. You can cancel and choose another method.' : 'Prepare your passkey above, or choose another available method.'}</p> :
        <TextField id="mfa-verification-code" label={flow.method === 'totp' ? 'Authenticator code' : 'Unused recovery code'} aria-label={flow.method === 'totp' ? 'Authenticator code' : 'Unused recovery code'} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} value={flow.code} maxLength={flow.method === 'totp' ? 6 : 64} onChange={event => flow.setCode(event.target.value)} />}
      <Button type={flow.method === 'passkey' ? 'button' : 'submit'} className="min-h-11" loading={flow.busy} disabled={submitDisabled} onClick={flow.method === 'passkey' ? () => void flow.submit() : undefined}>{flow.method === 'passkey' ? 'Use passkey' : 'Verify and continue'}</Button>
      <p>Lost every method and recovery code? Account recovery requires support review. Email access alone cannot remove verification.</p>
      <Button type="button" variant="secondary" onClick={() => { prompt.cancel(); navigate('/settings/mfa-recovery'); }}>Review sign-in security recovery</Button>
    </>}
    {flow.error ? <p role="alert" className="text-rose-600 dark:text-rose-300">{flow.error}</p> : null}
  </form>;
}

export function MfaVerificationDialog() {
  const location = useLocation();
  const route = `${location.pathname}${location.search}`;
  const previousRoute = useRef(route);
  useEffect(() => { if (previousRoute.current !== route) { previousRoute.current = route; securityChallenges.cancel(); } }, [route]);
  const [prompt, setPrompt] = useState<SecurityPrompt | null>(null);
  useEffect(() => securityChallenges.register(value => { setPrompt(value); return () => setPrompt(null); }), []);
  const close = () => {
    if (!prompt) return;
    if ((location.pathname === '/admin' || location.pathname === '/admin/dashboard') &&
        prompt.challenge.sensitivity === 'SENSITIVE_READ' && prompt.challenge.code === 'STEP_UP_REQUIRED')
      deferDashboardReadPrompt(prompt.identity);
    prompt.cancel();
  };
  useOverlayBackClose(Boolean(prompt) && prompt?.challenge.code !== 'MFA_ENROLLMENT_REQUIRED', close);
  if (prompt?.challenge.code === 'MFA_ENROLLMENT_REQUIRED') return <MfaEnrollmentContent key={prompt.identity} prompt={prompt} />;
  return <Modal open={Boolean(prompt)} onClose={close} title="Verify your identity" size="sm">
    {prompt ? <div key={`${prompt.identity}:${prompt.challenge.challengeId ?? 'enrollment'}`}>
      {prompt.challenge.code === 'PARENT_SESSION_VERIFICATION_REQUIRED' ? <PhoneSessionVerification prompt={prompt} /> : <MfaVerifyContent prompt={prompt} />}
      <Button className="mt-4" variant="secondary" onClick={close}>Cancel verification</Button>
    </div> : null}
  </Modal>;
}

function PhoneSessionVerification({ prompt }: { prompt: SecurityPrompt }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const verify = async () => {
    if (pending.current || !prompt.isCurrent()) return;
    const controller = new AbortController(); pending.current = controller; setBusy(true); setError('');
    try {
      await requestPhoneSessionVerification(prompt.challenge.parentSessionId!, controller.signal);
      if (!controller.signal.aborted && prompt.isCurrent()) prompt.complete({ actionProof: null });
    } catch (failure) {
      if (!controller.signal.aborted && prompt.isCurrent()) setError(failure instanceof Error ? failure.message : 'Phone verification did not finish.');
    } finally {
      if (pending.current === controller) { pending.current = null; if (!controller.signal.aborted) setBusy(false); }
    }
  };
  return <div className="space-y-4 break-words">
    <p>ARU flagged the phone session that opened Studio. Verify that phone session first, then resume here. Verifying this Studio session cannot unlock your phone.</p>
    <Button loading={busy} disabled={busy} onClick={() => void verify()}>Verify on this phone</Button>
    <Button variant="secondary" disabled={busy} onClick={() => prompt.complete({ actionProof: null })}>I verified the phone; retry Studio</Button>
    {error ? <p role="alert">{error}</p> : null}
  </div>;
}

function MfaEnrollmentContent({ prompt }: { prompt: SecurityPrompt }) {
  const [kind, setKind] = useState<'add' | 'passkey'>('add');
  const chosen = useRef(kind); chosen.current = kind;
  return <MfaSetupModal key={kind} mode={{ kind }} isCurrent={() => chosen.current === kind && prompt.isCurrent()}
    onMethodChange={setKind}
    onClose={() => { deferMfaEnrollmentPrompt(prompt.identity); prompt.cancel(); }}
    onDone={() => { clearMfaEnrollmentDeferral(prompt.identity); prompt.complete({ actionProof: null, enrolled: true }); }} />;
}

export function MfaSettingsPanel({ actorId }: { actorId: string }) {
  const [rawStatus, setStatus] = useState<MfaStatus | null>(null), [error, setError] = useState('');
  const authority = useBoundSecurityAuthority(actorId);
  const [version, setVersion] = useState(0), [mode, setMode] = useState<MfaJourneyMode | null>(null);
  const initialIdentity = useRef(identity());
  const status = authority.identity && authority.identity === initialIdentity.current ? rawStatus : null;
  const chosenMode = useRef(mode); chosenMode.current = mode;
  const passkeySupport = usePasskeySupport(status?.passkeys);
  const current = () => Boolean(initialIdentity.current) && identity() === initialIdentity.current;
  useEffect(() => securityChallenges.onCancel(() => { setMode(null); setStatus(null); setVersion(value => value + 1); }), []);
  useEffect(() => {
    const controller = new AbortController(); setError(''); setStatus(null);
    if (initialIdentity.current !== authority.identity) setMode(null);
    initialIdentity.current = authority.identity;
    if (!authority.identity) {
      if (!authority.pending) setError('Your sign-in could not be confirmed. Retry verification methods or sign in again.');
      return () => controller.abort();
    }
    SecurityMfaApi.status(controller.signal, authority.identity).then(result => { if (!controller.signal.aborted && current()) setStatus(result); })
      .catch(failure => { if (!controller.signal.aborted) setError(mfaErrorMessage(failure)); });
    return () => controller.abort();
  }, [actorId, version, authority.identity, authority.pending]);
  const close = () => { chosenMode.current = null; setMode(null); setVersion(value => value + 1); };
  return <section className="space-y-4 py-6" data-settings-section>
    <SettingsSectionHeading>Multi-factor authentication (MFA)</SettingsSectionHeading>
    <p>Add an extra proof of identity to protect financial and security actions.</p>
    {!status && !error ? <p role="status">Loading verification methods…</p> : null}
    {error ? <><p role="alert">{error}</p><Button onClick={() => { authority.retry(); setVersion(value => value + 1); }}>Retry methods</Button></> : null}
    {status ? <>
      {!status.factors.length ? <p>No verification methods are set up yet.</p> : <>
        <p>{status.recoveryCodesRemaining} unused recovery codes. Keep at least one verified method.</p>
        {status.factors.map(factor => <div key={factor.id} className="space-y-2 py-3">
          <h3 className="font-medium break-words">{factor.label}</h3><p>{factor.kind === 'TOTP' ? 'Authenticator app' : 'Passkey'} · Verified</p>
          <div className="flex flex-wrap gap-3">
            {factor.kind === 'TOTP' ? <Button variant="secondary" onClick={() => setMode({ kind: 'replace', factorId: factor.id })}>Replace authenticator</Button> : null}
            <Button variant="secondary" disabled={status.factors.length < 2} onClick={() => setMode({ kind: 'remove', factorId: factor.id })}>Remove method</Button>
          </div>
        </div>)}
        {status.factors.length === 1 ? <p>Add and verify a replacement before removing your last method.</p> : null}
        <Button variant="secondary" onClick={() => setMode({ kind: 'regenerate' })}>Replace recovery codes</Button>
      </>}
      {!status.factors.some(factor => factor.kind === 'TOTP') ? <Button disabled={status.factors.length >= 10} onClick={() => setMode({ kind: 'add' })}>Set up authenticator</Button> : null}
      <Button disabled={status.factors.length >= 10 || !passkeySupport.available} onClick={() => setMode({ kind: 'passkey' })}>Add passkey</Button>
      {passkeySupport.checking ? <p role="status">Checking passkey support…</p> : passkeySupport.message ? <p>{passkeySupport.message}</p> : null}
      {status.factors.length >= 10 ? <p>You have 10 verified methods. Remove an unused method before adding another.</p> : null}
      <Button variant="secondary" onClick={() => setVersion(value => value + 1)}>Refresh verification methods</Button>
    </> : null}
    <Link to="/settings/mfa-recovery" className="inline-block py-3 underline">Lost your verification methods? Review sign-in security recovery</Link>
    {mode && authority.identity && authority.identity === initialIdentity.current ? <MfaSetupModal mode={mode} isCurrent={() => chosenMode.current === mode && current()} onClose={close} /> : null}
  </section>;
}
