import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { env } from '@/config/env';
import { patchUser } from '@/features/userSlice';
import { notifyEmailVerificationConfirmed, refreshEmailVerification } from '@/utils/emailVerificationSync';
import BrandWordmark from '@/components/brand/BrandWordmark';
import type { RootState } from '@/store';

type VerifyStatus = 'verifying' | 'success' | 'expired' | 'invalid' | 'retry' | 'pending';
const primaryClass = 'w-full rounded-xl bg-[var(--brand-primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-primary-strong)] disabled:opacity-60';
const secondaryClass = 'text-sm font-semibold text-[var(--brand-primary)] underline';
const safeOrigin = 'https://same-origin.invalid';
const signInPath = '/email/sign-in';

const signInHref = () => {
  // This selects a browser-supported handoff format, not whether the app is installed.
  // The browser resolves the explicit package or visits the HTTPS fallback.
  const agent = window.navigator.userAgent;
  if (!/Android/i.test(agent) || !/(?:Chrome|Chromium|EdgA)\//i.test(agent)) return signInPath;
  const fallback = new URL(signInPath, window.location.origin).href;
  return `intent://login#Intent;scheme=arumobile;package=com.wiez.wiez;S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
};

const sanitizeNextPath = (path: string): string => {
  const hasControlCharacter = [...path].some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
  if (!path.startsWith('/') || path.includes('\\') || hasControlCharacter) return '/';
  try {
    const url = new URL(path, safeOrigin);
    if (url.origin !== safeOrigin) return '/';
    if (url.pathname === '/studio/store' || url.pathname.startsWith('/studio/store/')) return '/profile';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
};

const maskEmailHint = (email: string): string => {
  const [local, domain] = email.trim().split('@');
  if (!local || !domain) return '';
  const [domainName, ...rest] = domain.split('.');
  return `${local.slice(0, 2)}***@${domainName.slice(0, 2)}***${rest.length ? `.${rest.join('.')}` : ''}`;
};

const readLink = (search: string, hash: string, adminBrowser: boolean) => {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.slice(1));
  const token = (fragment.get('token') ?? (adminBrowser ? '' : query.get('token')) ?? '').trim();
  return {
    token,
    pending: !token && query.get('pending') === '1',
    emailHint: maskEmailHint(query.get('email') ?? ''),
    nextPath: sanitizeNextPath(fragment.get('next') ?? query.get('next') ?? ''),
  };
};

const VerifyEmailConfirmation: React.FC<{ adminBrowser?: boolean }> = ({ adminBrowser = false }) => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const userId = useSelector((state: RootState) => state.user.profile?.id);
  const [{ token, pending, emailHint, nextPath }] = useState(() => readLink(location.search, location.hash, adminBrowser));
  const [status, setStatus] = useState<VerifyStatus>(token ? 'verifying' : pending ? 'pending' : 'invalid');
  const [adminConfirmed, setAdminConfirmed] = useState(false);
  const adminContinuation = adminBrowser || adminConfirmed;
  const submitting = useRef(false);
  const uncertainCompletion = useRef(false);
  const webDestination = adminContinuation ? (userId ? '/admin' : '/login') : (userId ? '/profile' : '/login');
  const state = adminContinuation ? { from: '/admin' } : undefined;
  const automaticStarted = useRef(false);
  const currentUserId = useRef(userId);
  currentUserId.current = userId;

  // Keep tokens in memory only; scrub the original URL before any handoff.
  useEffect(() => {
    if ((token || adminBrowser) && (location.search || location.hash)) {
      navigate(location.pathname, { replace: true, state: location.state });
    }
  }, [adminBrowser, location.hash, location.pathname, location.search, location.state, navigate, token]);

  const verify = useCallback(async () => {
    if (!token || submitting.current) return;
    submitting.current = true;
    setStatus('verifying');
    const abort = new AbortController();
    const timeout = window.setTimeout(() => abort.abort(), 15_000);
    try {
      const response = await fetch(`${env.apiBaseUrl.replace(/\/+$/, '')}/auth/verify-email/confirm`, {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ token }),
        signal: abort.signal,
      });
      if (!response.ok) {
        if (![400, 404, 410, 422].includes(response.status)) {
          uncertainCompletion.current = true;
          setStatus('retry');
          return;
        }
        const failure = await response.json().catch(() => null) as { message?: unknown } | null;
        const expired = response.status === 410 || (
          typeof failure?.message === 'string' && /^This verification link has expired\b/i.test(failure.message)
        );
        setStatus(uncertainCompletion.current ? 'retry' : expired ? 'expired' : 'invalid');
        return;
      }
      const payload = await response.json() as { verified?: boolean; browserContinuation?: unknown; data?: { verified?: boolean; browserContinuation?: unknown } };
      if (payload.verified !== true && payload.data?.verified !== true) {
        uncertainCompletion.current = true;
        setStatus('retry');
        return;
      }
      setAdminConfirmed(payload.browserContinuation === '/admin' || payload.data?.browserContinuation === '/admin');
      setStatus('success');
      // The link may be for a different account. Never set the flag from its response.
      const signedInId = currentUserId.current;
      if (signedInId) {
        void refreshEmailVerification(signedInId, (isEmailVerified) =>
          isEmailVerified && dispatch(patchUser({ id: signedInId, isEmailVerified }))).catch(() => undefined);
      }
      notifyEmailVerificationConfirmed();
    } catch {
      uncertainCompletion.current = true;
      setStatus('retry');
    } finally {
      window.clearTimeout(timeout);
      submitting.current = false;
    }
  }, [dispatch, token]);

  // A GET/preview does not verify. The active document POSTs automatically,
  // although a scanner that executes a visible JS page can still behave like a browser.
  useEffect(() => {
    if (!token) return;
    const start = () => {
      if (automaticStarted.current || document.visibilityState !== 'visible' ||
          (document as Document & { prerendering?: boolean }).prerendering) return;
      automaticStarted.current = true;
      void verify();
    };
    document.addEventListener('visibilitychange', start);
    document.addEventListener('prerenderingchange', start);
    start();
    return () => {
      document.removeEventListener('visibilitychange', start);
      document.removeEventListener('prerenderingchange', start);
    };
  }, [token, verify]);

  const checkSignedInStatus = () => {
    const signedInId = currentUserId.current;
    if (!signedInId) return;
    void refreshEmailVerification(signedInId, (isEmailVerified) =>
      isEmailVerified && dispatch(patchUser({ id: signedInId, isEmailVerified }))).catch(() => undefined);
  };

  const regularContent = {
    verifying: ['Verifying your email', 'This should only take a moment.'],
    success: ['Email verified', userId
      ? 'Your current sign-in has not changed. If this link was for a different account, sign in with that account separately.'
      : 'Sign in to continue to ARu.'],
    expired: ['Link expired', 'Sign in to the account you signed up with, open Profile, and choose Resend email for a new link.'],
    invalid: ['Link unavailable', 'Reopen the original email link, or sign in to the account you signed up with and check your email status in Profile. Request a new link only if needed.'],
    retry: ['Verification not confirmed', 'It may have gone through. Try again, reopen the original email link, or check your email status in Profile before requesting a new link.'],
    pending: ['Verify your email', emailHint
      ? `We sent a verification link to ${emailHint}. Open the email to confirm your address.`
      : 'We sent you a verification email. Open the email to confirm your address.'],
  };
  const content = adminContinuation ? {
    verifying: ['Verifying your Admin email', 'This confirms your email address, not a sign-in or verification method.'],
    success: adminConfirmed ? ['Admin email verified', 'Return to ARU Admin in your browser to finish setting up verification. Your sign-in has not changed.'] : regularContent.success,
    expired: ['Admin verification link expired', 'Sign in to ARU Admin in your browser and request a new verification link.'],
    invalid: ['Admin verification link unavailable', 'Reopen the original email in your browser or sign in to ARU Admin to request a new link.'],
    retry: ['Admin email verification not confirmed', 'It may have gone through. Check Admin verification settings in your browser before requesting a new link.'],
    pending: ['Verify your Admin email', 'Open the verification email in your browser to confirm the address.'],
  }[status] : regularContent[status];

  return (
    <main className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#7C3AED] via-[#A78BFA] to-[#F3E8FF] px-4">
      <div className="w-full max-w-md bg-white/95 rounded-3xl shadow-2xl p-8 flex flex-col items-center text-center">
        <div className="mb-4">
          <BrandWordmark logoSize={48} showName={false} />
        </div>
        <div role="status">
          <h1 className="text-2xl font-bold mb-3 text-[var(--brand-primary-strong)]">{content[0]}</h1>
          <p className="text-sm text-gray-600 leading-relaxed">{content[1]}</p>
        </div>
        <div className="mt-8 flex w-full flex-col items-center gap-4">
          {status === 'retry' && (
            <>
              <button type="button" onClick={() => void verify()} className={primaryClass}>Try again</button>
              <Link to={webDestination} state={state} replace onClick={checkSignedInStatus} className={secondaryClass}>{adminBrowser ? (userId ? 'Open ARU Admin' : 'Sign in to ARU Admin') : userId ? 'Check your profile' : 'Sign in to check verification'}</Link>
            </>
          )}
          {status === 'success' && (
            adminContinuation
              ? <Link to={webDestination} state={state} className={primaryClass}>{userId ? 'Return to ARU Admin' : 'Sign in to ARU Admin'}</Link>
              : <a href={signInHref()} className={primaryClass}>Sign in</a>
          )}
          {(status === 'invalid' || status === 'expired') && (
            <Link to={webDestination} state={state} replace onClick={checkSignedInStatus} className={primaryClass}>{adminBrowser ? (userId ? 'Open ARU Admin' : 'Sign in to ARU Admin') : userId ? 'Open profile to resend' : 'Sign in to request a new link'}</Link>
          )}
          {status === 'pending' && (
            <>
              <Link to={adminBrowser ? webDestination : nextPath} state={state} className={primaryClass}>I have verified</Link>
              <Link to="/login" className={secondaryClass}>Sign in</Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
};

export default VerifyEmailConfirmation;
