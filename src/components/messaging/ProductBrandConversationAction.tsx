import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { getApiSecurityIdentity, getApiSessionScope } from '@/api/httpClient';
import { messagingApi } from '@/api/MessagingApi';
import { resolveExistingBrandConversation } from '@/lib/resolveExistingBrandConversation';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { inboxIconDef } from '@/components/icons/definitions/inbox';

const AuthRequiredPrompt = lazy(() => import('@/components/auth/AuthRequiredPrompt'));

type Props = { brandId?: string | null; actorId?: string | null; authenticated: boolean; blocked: boolean; allowNewConversation?: boolean; fullWidth?: boolean };

export default function ProductBrandConversationAction({ brandId, actorId, authenticated, blocked, allowNewConversation = false, fullWidth = false }: Props) {
  const navigate = useNavigate();
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [composing, setComposing] = useState(false);
  const [guestPromptKey, setGuestPromptKey] = useState<string | null>(null);
  const messageButtonRef = useRef<HTMLButtonElement>(null);
  const [body, setBody] = useState('');
  const attempt = useRef<{ body: string; id: string } | null>(null);
  const request = useRef(0);
  const stateKey = JSON.stringify([brandId, actorId, authenticated, blocked, allowNewConversation, getApiSecurityIdentity(), getApiSessionScope()]);
  const guestPromptOpen = guestPromptKey === stateKey && !authenticated && !blocked && Boolean(brandId);
  const currentKey = useRef(stateKey);
  currentKey.current = stateKey;
  const active = useRef(false);
  useEffect(() => {
    active.current = false;
    attempt.current = null;
    setBusy(false);
    setComposing(false);
    setGuestPromptKey(null);
    setBody('');
    return () => { request.current += 1; active.current = false; };
  }, [stateKey]);
  const open = async () => {
    if (blocked || !brandId || active.current) return;
    if (!authenticated) { setGuestPromptKey(stateKey); return; }
    if (!actorId) { toast.info('Please sign in to message this brand.'); return; }
    if (composing) { setComposing(false); return; }
    const identity = getApiSecurityIdentity(), scope = getApiSessionScope();
    if (!identity || identity.split(':')[0] !== actorId) return;
    active.current = true;
    setBusy(true);
    const ticket = ++request.current;
    const current = () => ticket === request.current && currentKey.current === stateKey &&
      getApiSecurityIdentity() === identity && getApiSessionScope() === scope;
    try {
      const threadId = await resolveExistingBrandConversation(brandId);
      if (!current()) return;
      if (threadId) navigate('/messages?threadId=' + encodeURIComponent(threadId));
      else if (allowNewConversation) setComposing(true);
      else toast.info('You do not have an existing conversation with this brand yet.');
    } catch {
      if (current()) toast.error('Unable to open this brand conversation. Please try again.');
    } finally {
      if (current()) { active.current = false; setBusy(false); }
    }
  };
  const send = async () => {
    const text = body.trim();
    if (!composing || !allowNewConversation || blocked || !brandId || !authenticated || !actorId || !text || text.length > 4000 || active.current) return;
    const identity = getApiSecurityIdentity(), scope = getApiSessionScope();
    if (!identity || identity.split(':')[0] !== actorId) return;
    if (attempt.current && attempt.current.body !== text) { toast.info('Check your inbox before sending a different message.'); return; }
    const message = attempt.current ?? {body:text,id:typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`};
    attempt.current = message;
    const ticket = ++request.current;
    const current = () => ticket === request.current && currentKey.current === stateKey && getApiSecurityIdentity() === identity && getApiSessionScope() === scope;
    active.current = true;
    setBusy(true);
    try {
      // Only explicit Send writes. No client-supplied product metadata: the server owns context visibility.
      await messagingApi.sendBrandMessage(brandId,{bodyText:message.body,clientMessageId:message.id});
      if (!current()) return;
      attempt.current = null;
      setBody('');
      setComposing(false);
      toast.success('Message sent. Replies appear in your inbox.');
      try {
        const threadId = await resolveExistingBrandConversation(brandId);
        if (current() && threadId) navigate('/messages?threadId=' + encodeURIComponent(threadId));
      } catch { /* A successful send must not be repeated just because the thread lookup failed. */ }
    } catch {
      if (current()) toast.error('Message delivery could not be confirmed. Check your inbox, then retry the same message if needed.');
    } finally {
      if (current()) {active.current = false; setBusy(false); }
    }
  };
  return <>
    <button ref={messageButtonRef} type="button" onClick={() => void open()} disabled={blocked || !brandId || busy} aria-expanded={composing || guestPromptOpen} aria-haspopup={!authenticated ? 'dialog' : undefined} aria-busy={busy}
      className={`${fullWidth ? 'col-span-2' : ''} inline-flex flex-wrap items-center justify-center gap-1.5 w-full min-w-0 min-h-12 rounded-xl px-2 py-2 border border-[color:var(--wiez-action-brand)]/40 bg-[color:var(--surface-muted)] text-[color:var(--text-primary)] text-xs font-semibold leading-tight whitespace-normal break-words transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}>
      <span aria-hidden="true" className="inline-flex shrink-0 items-center leading-none"><AruIconGlyph def={inboxIconDef} size={17} /></span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{busy ? 'Opening conversation...' : 'Message Brand'}</span>
    </button>
    {guestPromptOpen ? <Suspense fallback={null}>
      <AuthRequiredPrompt isOpen
        title="Sign in to message this brand"
        description="Sign in or create an account to send this brand a message."
        onClose={() => {
          setGuestPromptKey(null);
          messageButtonRef.current?.focus({ preventScroll: true });
        }}
        onAuthNavigate={() => setGuestPromptKey(null)} />
    </Suspense> : null}
    {composing && !blocked && allowNewConversation ? <div className="col-span-full flex min-w-0 flex-col gap-2" role="group" aria-label="Write to this brand">
      <label htmlFor={inputId} className="sr-only">Message this brand</label>
      <textarea id={inputId} value={body} onChange={event=>setBody(event.target.value)} disabled={busy} maxLength={4000} rows={2} placeholder="Write your message..." className="w-full min-w-0 rounded-xl p-2 bg-[color:var(--surface-muted)] text-sm text-theme" />
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={()=>setComposing(false)} className="text-xs font-semibold px-3 py-2">Cancel</button>
        <button type="button" disabled={busy || !body.trim()} onClick={()=>void send()} className="rounded-lg bg-[color:var(--brand-primary)] text-white text-xs font-semibold px-3 py-2 disabled:opacity-50">{busy?'Sending...':'Send message'}</button>
      </div>
    </div> : null}
  </>;
}
