import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { apiClient, getApiSessionScope } from '@/api/httpClient';
import { env } from '@/config/env';
import {
  attemptAutomaticVerificationAppSignIn,
  verificationAppSignInUrl,
} from '@/auth/verificationAppHandoff';
import type { AuthProfileResponse, AuthUserDto } from '@/types/auth';
import { unwrapApiResponse } from '@/types/auth';
import { setUser } from '@/features/userSlice';
import BrandWordmark from '@/components/brand/BrandWordmark';
import type { RootState } from '@/store';

type VerifyStatus = 'ready' | 'verifying' | 'success' | 'invalid' | 'retry' | 'pending';
const primaryClass = 'w-full rounded-xl bg-[var(--brand-primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-primary-strong)] disabled:opacity-60';
const secondaryClass = 'text-sm font-semibold text-[var(--brand-primary)] underline';
const safeOrigin = 'https://same-origin.invalid';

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

const readLink = (search: string, hash: string) => {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.slice(1));
  const token = (fragment.get('token') ?? query.get('token') ?? '').trim();
  return {
    token,
    pending: !token && query.get('pending') === '1',
    emailHint: maskEmailHint(query.get('email') ?? ''),
    nextPath: sanitizeNextPath(fragment.get('next') ?? query.get('next') ?? ''),
  };
};

const VerifyEmailConfirmation: React.FC = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const userId = useSelector((state: RootState) => state.user.profile?.id);
  const [{ token, pending, emailHint, nextPath }] = useState(() => readLink(location.search, location.hash));
  const [status, setStatus] = useState<VerifyStatus>(token ? 'ready' : pending ? 'pending' : 'invalid');
  const submitting = useRef(false);
  const webDestination = userId ? '/profile' : '/login';
  const nativeDestination = verificationAppSignInUrl(
    window.navigator.userAgent,
    new URL(webDestination, window.location.origin).href,
  );
  const automaticLaunchAttempted = useRef(false);

  useEffect(() => {
    if (status !== 'success' || automaticLaunchAttempted.current) return;
    automaticLaunchAttempted.current = true;
    attemptAutomaticVerificationAppSignIn();
  }, [status]);

  // Capture the fragment (or old query token) in memory before clearing it from
  // browser history. Opening the link, prefetching, and previews never submit.
  useEffect(() => {
    if (token && (location.search || location.hash)) {
      navigate(location.pathname, { replace: true, state: location.state });
    }
  }, [location.hash, location.pathname, location.search, location.state, navigate, token]);

  const verify = async () => {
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
        setStatus([400, 404, 410, 422].includes(response.status) ? 'invalid' : 'retry');
        return;
      }
      const payload = await response.json() as { verified?: boolean; data?: { verified?: boolean } };
      if (payload.verified !== true && payload.data?.verified !== true) {
        setStatus('retry');
        return;
      }
      setStatus('success');
      if (userId) {
        // Refresh the existing session only; never infer its identity/status
        // from the email link, which may have been issued for another account.
        const scope = getApiSessionScope();
        void apiClient.get('/auth/profile', { params: { _authProfileTs: Date.now() } })
          .then(({ data }) => {
            const profile = unwrapApiResponse<AuthProfileResponse | AuthUserDto>(data);
            const user = 'user' in profile ? profile.user : profile;
            if (getApiSessionScope() === scope && user?.id === userId) dispatch(setUser(user));
          })
          .catch(() => undefined);
      }
    } catch {
      setStatus('retry');
    } finally {
      window.clearTimeout(timeout);
      submitting.current = false;
    }
  };

  const content = {
    ready: ['Verify your email', 'Confirm this email address for the ARu account you signed up for.'],
    verifying: ['Verifying your email', 'This should only take a moment.'],
    success: ['Email verified', 'You can now sign in to your ARu account.'],
    invalid: ['Link unavailable', 'This link is missing, invalid or expired. Sign in to the account you signed up with and choose Resend email to get a new link.'],
    retry: ['Verification didn’t finish', 'Please try again.'],
    pending: ['Verify your email', emailHint
      ? `We sent a verification link to ${emailHint}. Open the email to confirm your address.`
      : 'We sent you a verification email. Open the email to confirm your address.'],
  }[status];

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
          {(status === 'ready' || status === 'retry' || status === 'verifying') && (
            <button type="button" onClick={() => void verify()} disabled={status === 'verifying'} className={primaryClass}>
              {status === 'retry' ? 'Try again' : status === 'verifying' ? 'Verifying…' : 'Verify email'}
            </button>
          )}
          {status === 'success' && (
            <>
              <a href={nativeDestination} className={primaryClass}>Sign in on the ARu app</a>
              <Link to={webDestination} replace className={secondaryClass}>Continue on web</Link>
            </>
          )}
          {status === 'invalid' && (
            <Link to={webDestination} replace className={primaryClass}>{userId ? 'Go to profile' : 'Sign in to request a new link'}</Link>
          )}
          {status === 'pending' && (
            <>
              <Link to={nextPath} className={primaryClass}>I have verified</Link>
              <Link to="/login" className={secondaryClass}>Sign in</Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
};

export default VerifyEmailConfirmation;
