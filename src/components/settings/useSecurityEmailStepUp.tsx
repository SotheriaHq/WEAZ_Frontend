import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import Modal from '@/components/ui/Modal';
import { getApiSecurityIdentity, getApiSessionScope, type SessionRequestConfig } from '@/api/httpClient';
import PasswordInput from '@/components/forms/PasswordInput';

export const ACCOUNT_SECURITY_EMAILS = new Set([
  'auth.signin.new_device','auth.signin.high_risk','auth.password.changed','auth.email.changed','auth.two_factor.disabled',
]);
export function isProtectedSecurityEmail(key: string, critical?: readonly string[]) {
  return ACCOUNT_SECURITY_EMAILS.has(key) || Boolean(critical?.includes(key));
}
type Proof = { payload: { complianceAcknowledged: true; stepUpPassword: string }; config: SessionRequestConfig };
type Pending = { actor: string; identity: string; scope: number; resolve: (result: Proof | null) => void };

export function useSecurityEmailStepUp(actorId: string | undefined) {
  const pending = useRef<Pending | null>(null);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const finish = (value: Proof | null) => {
    const operation = pending.current;
    pending.current = null;
    setPassword('');
    setOpen(false);
    operation?.resolve(value);
  };
  useEffect(() => () => {
    const operation = pending.current;
    pending.current = null;
    operation?.resolve(null);
  }, [actorId]);
  useEffect(() => { setPassword(''); setOpen(false); }, [actorId]);

  const request = (): Promise<Proof | null> => {
    if (pending.current) return Promise.resolve(null);
    const identity = getApiSecurityIdentity();
    if (!actorId || !identity?.startsWith(`${actorId}:`)) { toast.error('Confirm your sign-in before changing security alerts.'); return Promise.resolve(null); }
    return new Promise(resolve => {
      pending.current = {actor:actorId,identity,scope:getApiSessionScope(),resolve};
      setOpen(true);
    });
  };

  const dialog = (
    <Modal open={open} onClose={() => finish(null)} title="Confirm security email change" size="sm">
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        const operation = pending.current;
        if (!operation || !password || operation.actor !== actorId || operation.identity !== getApiSecurityIdentity() ||
            operation.scope !== getApiSessionScope()) { finish(null); return; }
        finish({payload:{complianceAcknowledged:true,stepUpPassword:password},
          config:{_securityIdentity:operation.identity,_authScope:operation.scope}});
      }}>
        <p>Turning off a security email can hide important account alerts. Confirm with your password to continue.</p>
        <label className="block text-sm font-medium">Current password
          <PasswordInput autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)}
            className="mt-1 w-full rounded-lg border px-3 py-2" required />
        </label>
        <div className="flex justify-end gap-3">
          <button type="button" className="rounded-lg border px-4 py-2" onClick={()=>finish(null)}>Cancel</button>
          <button type="submit" disabled={!password} className="rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:opacity-60">Confirm change</button>
        </div>
      </form>
    </Modal>
  );
  return {request,dialog};
}
