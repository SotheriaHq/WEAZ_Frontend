import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Eye, EyeOff, Mail, Lock, User, ShoppingBag, Scissors, Sparkles, Heart, Palette, Check, ArrowRight } from 'lucide-react';
import { isAxiosError } from 'axios';
import type { AuthTokensResponse, ApiSuccessPayload } from '../types/auth';
import { unwrapApiResponse } from '../types/auth';
import { useDispatch } from 'react-redux';
import { setUser } from '../features/userSlice';
import { addLocalNotification } from '../features/notificationsSlice';
import { useNavigate, Link } from 'react-router-dom';
import { openConsentSettings } from '@/privacy/consent';
import { apiClient, persistAccessToken, dropStoredAccessToken } from '../api/httpClient';
import { AuthApi } from '@/api/AuthApi';
import { getRequiredLegalAcceptances, LEGAL_SIGNUP_DOCUMENT_KEYS } from '@/api/LegalApi';
import { getFriendlyErrorMessage } from '@/utils/errorMessage';
import { env } from '@/config/env';

import '../styles/auth.css';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import BrandWordmark from '@/components/brand/BrandWordmark';
import GoogleSignInOverlayButton from '@/components/auth/GoogleSignInOverlayButton';
import {
  PasswordMatchFeedback,
  PasswordPolicyFeedback,
} from '@/components/auth/PasswordPolicyFeedback';
import { AppleLogoIcon } from '@/components/auth/SocialAuthIcons';
import { PRODUCT_NAME } from '@/brand/identity';
import { hasActiveBrandMembership } from '@/lib/brandAccess';
import { signupPersonNameField } from '@/lib/signupPersonName';
import { PASSWORD_POLICY_MIN_LENGTH, getPasswordPolicyErrorMessage } from '@/lib/passwordPolicy';

const CONFETTI_STORAGE_KEY = 'wiez-signup-confetti';

const hasCelebratedSignup = (userId: string | undefined | null): boolean => {
  if (!userId || typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(CONFETTI_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(parsed) && parsed.includes(userId);
  } catch {
    return true;
  }
};

const markCelebratedSignup = (userId: string | undefined | null) => {
  if (!userId || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CONFETTI_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    const next = Array.isArray(parsed) ? Array.from(new Set([...parsed, userId])) : [userId];
    window.localStorage.setItem(CONFETTI_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // best-effort only
  }
};

const fireSignupConfetti = async () => {
  try {
    const confetti = (await import('canvas-confetti')).default;
    const shoot = (particleRatio: number, opts: Record<string, unknown>) => {
      confetti({
        particleCount: Math.floor(160 * particleRatio),
        startVelocity: 45,
        spread: 70,
        ticks: 120,
        origin: { y: 0.6 },
        ...opts,
      });
    };

    shoot(0.25, { spread: 26, startVelocity: 55 });
    shoot(0.2, { spread: 60 });
    shoot(0.35, { spread: 100, decay: 0.92, scalar: 0.9 });
    shoot(0.1, { spread: 120, startVelocity: 40 });
    shoot(0.1, { spread: 120, startVelocity: 60 });
  } catch {
    // ignore confetti load issues
  }
};

const celebrateSignupOnce = async (userId: string | undefined | null) => {
  if (hasCelebratedSignup(userId)) return;
  await fireSignupConfetti();
  markCelebratedSignup(userId);
};

const signupSchema = z.object({
  firstName: signupPersonNameField('First name'),
  lastName: signupPersonNameField('Last name'),
  brandFullName: z
    .string()
    .trim()
    .max(120, { message: 'Brand name must be 120 characters or fewer' })
    .optional(),
  email: z
    .string()
    .trim()
    .min(1, { message: 'Email is required' })
    .email({ message: 'Please provide a valid email address' }),
  password: z
    .string()
    .min(1, { message: 'Password is required' })
    .min(PASSWORD_POLICY_MIN_LENGTH, { message: getPasswordPolicyErrorMessage('Password') })
    .refine((value) => !/\s/.test(value), { message: 'Password cannot contain spaces' }),
  confirmPassword: z
    .string()
    .min(1, { message: 'Please confirm your password' }),
  userType: z.enum(['REGULAR', 'BRAND'], { message: 'Please select an account type' }),
  agreeTerms: z.literal(true, { message: 'You must agree to the terms' }),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
}).refine((data) => {
  if (data.userType === 'BRAND') {
    return data.brandFullName && data.brandFullName.trim().length >= 2;
  }
  return true;
}, {
  message: 'Brand name is required',
  path: ['brandFullName'],
});

type SignupFormValues = z.infer<typeof signupSchema>;

const LoadingScreen = () => (
  <div className="fixed inset-0 bg-[var(--surface-primary)] text-[var(--text-primary)] dark:bg-[var(--surface-primary)] flex items-center justify-center z-50">
    <div className="text-center">
      <div className="flex items-center justify-center gap-3 mb-6">
        <BrandWordmark
          logoSize={48}
          logoClassName="drop-shadow-[0_0_20px_rgba(212,175,55,0.45)]"
          
        />
      </div>
      <div className="flex space-x-2 justify-center mb-4">
        <div className="w-3 h-3 bg-[var(--brand-primary-strong)] rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
        <div className="w-3 h-3 bg-[var(--brand-accent)] rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
        <div className="w-3 h-3 bg-[var(--brand-primary-strong)] rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
      </div>
      <p className="text-[var(--text-secondary)] text-lg">Creating your fashion journey...</p>
    </div>
  </div>
);

const SignUpPage = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, dirtyFields },
    reset,
    setError,
    setValue,
    trigger,
    watch,
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      brandFullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      userType: undefined,
      agreeTerms: undefined,
    },
  });

  const watchPassword = watch('password') || '';
  const watchConfirmPassword = watch('confirmPassword') || '';
  const watchUserType = watch('userType');

  const completeSignup = async (payload: AuthTokensResponse & {
    sessionStatus?: 'STARTED' | 'SIGN_IN_REQUIRED';
    verificationEmail?: { status?: string };
  }) => {
    const { accessToken, user } = payload;
    if (!user || !user.id) throw new Error('Invalid signup response');

    const delivery = payload.verificationEmail?.status;
    if (delivery === 'QUEUED') toast.info('Verification email queued. Check your inbox in a moment.');
    if (delivery === 'FAILED' || delivery === 'SUPPRESSED' || delivery === 'SKIPPED') {
      toast.info('Verification email was not sent. You can request another link after signing in.');
    }
    if (payload.sessionStatus === 'SIGN_IN_REQUIRED' || !accessToken) {
      toast.success('Account created. Please sign in to continue.');
      navigate('/login', { replace: true });
      return;
    }
    persistAccessToken(accessToken);

    dispatch(setUser(user));
    dispatch(addLocalNotification({ message: 'Account created successfully!' }));
    toast.success(`Welcome to ${PRODUCT_NAME}!`);

    await celebrateSignupOnce(user.id);

    const hasBrandAccess = hasActiveBrandMembership(user);
    const nextRoute =
      hasBrandAccess
        ? '/profile?modal=brand-setup&modalOrigin=prompt'
        : '/profile';

    if (hasBrandAccess) {
      localStorage.removeItem('wiez.brandProfileSetup.dismissedUntil');
    }

    navigate(nextRoute, { replace: true });

    setIsRedirecting(true);
    reset();
  };

  const onSubmit = async (data: SignupFormValues) => {
    setIsLoading(true);
    const normalizedEmail = data.email.trim();

    try {
      dropStoredAccessToken();
      const legalAcceptances = await getRequiredLegalAcceptances(
        LEGAL_SIGNUP_DOCUMENT_KEYS,
      );
      const signupRes = await apiClient.post<ApiSuccessPayload<AuthTokensResponse>>(
        '/auth/signup',
        {
          firstName: data.firstName,
          lastName: data.lastName,
          email: normalizedEmail,
          password: data.password,
          type: data.userType,
          ...(data.userType === 'BRAND' && data.brandFullName ? { brandFullName: data.brandFullName.trim() } : {}),
          legalAcceptances,
        },
        { headers: { Accept: 'application/json, application/vnd.aru.signup-outcome-v1+json;q=0.9' } },
      );
      await completeSignup(unwrapApiResponse(signupRes.data));
    } catch (error: unknown) {
      const responseMessage = getFriendlyErrorMessage(error, 'Sign up failed. Please try again.');
      if (isAxiosError(error)) {
        const data = error.response?.data as Record<string, unknown> | undefined;

        if (data && Array.isArray((data as { errors?: unknown }).errors)) {
          const serverErrors = (data as { errors: Array<Record<string, unknown>> }).errors;
          let displayedMessage = '';

          serverErrors.forEach((serverErrorRaw) => {
            const serverError = serverErrorRaw as {
              property?: string;
              messages?: unknown;
              constraints?: unknown;
            };
            const fieldName = serverError.property as keyof SignupFormValues | undefined;
            const messages =
              (Array.isArray(serverError.messages) && serverError.messages) ||
              (Array.isArray(serverError.constraints) && serverError.constraints) ||
              [];
            const message = messages.length > 0 ? String(messages[0]) : responseMessage;

            if (fieldName) {
              setError(fieldName, { type: 'server', message });
            }
            if (!displayedMessage && message) {
              displayedMessage = message;
            }
          });

          toast.error(displayedMessage || responseMessage);
        } else {
          if (error.response?.status === 409) {
            setError('email', { type: 'server', message: responseMessage });
          }
          toast.error(responseMessage);
        }
      } else {
        toast.error('Sign up failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleToken = async (idToken: string) => {
    const selectedType = watchUserType;
    const brandFullName = (watch('brandFullName') ?? '').trim();
    const agreedToTerms = watch('agreeTerms');

    if (!selectedType) {
      setError('userType', { type: 'manual', message: 'Please select an account type' });
      toast.error('Choose an account type before continuing with Google.');
      return;
    }

    if (selectedType === 'BRAND' && brandFullName.length < 2) {
      setError('brandFullName', { type: 'manual', message: 'Brand name is required' });
      toast.error('Enter your brand name before continuing with Google.');
      return;
    }

    if (!agreedToTerms) {
      setError('agreeTerms', { type: 'manual', message: 'You must agree to the terms' });
      toast.error('Agree to the Terms and Privacy Policy before continuing with Google.');
      return;
    }

    setGoogleLoading(true);
    try {
      dropStoredAccessToken();
      const legalAcceptances = await getRequiredLegalAcceptances(
        LEGAL_SIGNUP_DOCUMENT_KEYS,
      );
      const payload = await AuthApi.googleAuth({
        idToken,
        intent: 'SIGNUP',
        type: selectedType,
        ...(selectedType === 'BRAND' ? { brandFullName } : {}),
        legalAcceptances,
      });
      await completeSignup(payload);
    } catch (error: unknown) {
      if (isAxiosError(error)) {
        const data = error.response?.data as Record<string, unknown> | undefined;
        const responseMessage =
          (data && typeof data.message === 'string' && data.message) ||
          'Google signup could not be completed.';
        toast.error(responseMessage);
      } else {
        const message = (error as { message?: unknown })?.message;
        toast.error(typeof message === 'string' ? message : 'Google signup could not be completed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleError = (err: Error) => {
    toast.error(err.message || 'Google signup could not be completed.');
  };

  const handleAppleComingSoon = () => {
    toast.info('Apple signup is coming soon.');
  };

  if (isRedirecting) {
    return <LoadingScreen />;
  }

  return (
    <div className="min-h-screen w-full bg-[var(--surface-primary)] text-[var(--text-primary)] font-sans antialiased overflow-x-hidden">
      {/* Background Elements */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div
          className="absolute top-0 left-0 w-full h-full"
          style={{
            background:
              'radial-gradient(ellipse at top left, rgba(var(--brand-primary-rgb),0.25), var(--surface-primary))',
          }}
        ></div>
        <div className="auth-particle w-96 h-96 bottom-[-10%] left-[-5%] opacity-30 animate-pulse-slow absolute"></div>
        <div className="auth-particle w-64 h-64 top-[20%] right-[30%] opacity-20 animate-float absolute" style={{ animationDelay: '2s' }}></div>
        
        {/* New Decorative Shapes */}
        <div className="auth-floating-shape shape-diamond w-24 h-24 top-[15%] left-[10%] opacity-20 animate-float" style={{ animationDelay: '1s' }}></div>
        <div className="auth-floating-shape shape-circle w-32 h-32 bottom-[20%] right-[10%] opacity-10 animate-float" style={{ animationDelay: '3s' }}></div>
        <div className="auth-floating-shape shape-diamond w-16 h-16 top-[40%] left-[45%] opacity-10 animate-float" style={{ animationDelay: '4s' }}></div>
      </div>

      <div className="flex flex-col lg:flex-row min-h-screen w-full relative">
        {/* Left Side: Brand & Value Props */}
        <div className="hidden lg:flex lg:w-1/2 relative z-10 flex-col justify-between p-12 overflow-hidden">
          {/* Background Gradient */}
          <div className="absolute inset-0 z-0 bg-gradient-to-br from-[rgba(var(--brand-primary-strong-rgb),0.22)] via-[color:var(--surface-primary)] to-[color:var(--surface-primary)]"></div>

          {/* Logo */}
          <div className="relative z-10">
            <Link to="/" className="flex items-center gap-3 group">
              <BrandWordmark
                logoSize={40}
                logoClassName="drop-shadow-[0_0_14px_rgba(212,175,55,0.35)]"
                
              />
            </Link>
          </div>

          {/* Hero Content */}
          <div className="relative z-10 max-w-lg">
            <div className="w-16 h-1 bg-[var(--brand-accent)] mb-6"></div>
            <h2 className="text-4xl md:text-5xl font-serif font-medium leading-tight text-[var(--text-primary)] dark:text-white mb-6">
              Join the Fashion Revolution
            </h2>
            <p className="text-[var(--text-secondary)] dark:text-gray-300 text-lg mb-12">
              Connect with independent designers, discover unique pieces, and build your personal style collection.
            </p>

            {/* Value Props */}
            <div className="space-y-6">
              <div className="flex items-start gap-4 group">
                  <div className="w-12 h-12 rounded-xl bg-[rgba(var(--brand-primary-strong-rgb),0.15)] border border-[rgba(var(--brand-primary-strong-rgb),0.28)] flex items-center justify-center flex-shrink-0 group-hover:bg-[rgba(var(--brand-primary-strong-rgb),0.25)] transition-colors">
                    <Sparkles className="w-5 h-5 text-[var(--brand-accent)]" />
                  </div>
                  <div>
                    <h3 className="font-medium text-[var(--text-primary)] dark:text-white mb-1">Discover Unique Designs</h3>
                    <p className="text-[var(--text-secondary)] dark:text-gray-400 text-sm">Access exclusive collections from emerging fashion talents worldwide.</p>
                  </div>
                </div>

              <div className="flex items-start gap-4 group">
                <div className="w-12 h-12 rounded-xl bg-[rgba(var(--brand-primary-strong-rgb),0.15)] border border-[rgba(var(--brand-primary-strong-rgb),0.28)] flex items-center justify-center flex-shrink-0 group-hover:bg-[rgba(var(--brand-primary-strong-rgb),0.25)] transition-colors">
                  <Heart className="w-5 h-5 text-[var(--brand-accent)]" />
                </div>
                <div>
                  <h3 className="font-medium text-[var(--text-primary)] dark:text-white mb-1">Support Independent Designers</h3>
                  <p className="text-[var(--text-secondary)] dark:text-gray-400 text-sm">Directly connect with and support the creators you love.</p>
                </div>
              </div>

              <div className="flex items-start gap-4 group">
                <div className="w-12 h-12 rounded-xl bg-[rgba(var(--brand-primary-strong-rgb),0.15)] border border-[rgba(var(--brand-primary-strong-rgb),0.28)] flex items-center justify-center flex-shrink-0 group-hover:bg-[rgba(var(--brand-primary-strong-rgb),0.25)] transition-colors">
                  <Palette className="w-5 h-5 text-[var(--brand-accent)]" />
                </div>
                <div>
                  <h3 className="font-medium text-[var(--text-primary)] dark:text-white mb-1">Curate Your Style</h3>
                  <p className="text-[var(--text-secondary)] dark:text-gray-400 text-sm">Build collections that reflect your unique aesthetic vision.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Links. See Login.tsx — /about, /collections and /contact are
              not routes and every one of them 404'd. */}
          <div className="relative z-10 flex gap-6 text-sm text-[var(--text-secondary)] dark:text-gray-400">
            <Link to="/terms" className="hover:text-[var(--brand-accent)] transition-colors">Terms</Link>
            <Link to="/privacy" className="hover:text-[var(--brand-accent)] transition-colors">Privacy</Link>
            <Link to="/legal" className="hover:text-[var(--brand-accent)] transition-colors">Legal</Link>
            <button type="button" onClick={openConsentSettings} className="hover:text-[var(--brand-accent)] transition-colors">
              Cookie settings
            </button>
          </div>
        </div>

        {/* Right Side: Sign Up Form */}
        <div className="w-full lg:w-1/2 flex flex-col justify-center items-center px-4 pb-6 pt-5 sm:p-8 lg:p-12 relative z-10">
          {/* Mobile Logo */}
          <Link to="/" className="lg:hidden absolute top-8 left-8 flex items-center gap-3 group">
            <BrandWordmark
              logoSize={32}
              logoClassName="drop-shadow-[0_0_12px_rgba(212,175,55,0.45)] group-hover:drop-shadow-[0_0_18px_rgba(212,175,55,0.6)] transition-[filter]"
              
            />
          </Link>

          <div className="w-full max-w-md mt-16 lg:mt-0">
            {/* Sign Up Card - Brighter glass panel */}
            <div className="auth-glass-panel rounded-2xl p-5 sm:p-8 w-full">
              <div className="text-center mb-5">
                <h1 className="auth-heading text-4xl font-extrabold tracking-tight mb-3" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>Create Account</h1>
                <p className="auth-subtext text-base font-medium">Start your fashion journey with {PRODUCT_NAME}.</p>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="grid gap-2">
                {/* User Type Selection */}
                <div role="group" aria-labelledby="signup-role-label" aria-describedby="signup-role-feedback" className="grid gap-2">
                  <p id="signup-role-label" className="text-sm font-bold auth-label uppercase tracking-widest ml-1">
                    I am a...
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      aria-pressed={watchUserType === 'REGULAR'}
                      onClick={() => setValue('userType', 'REGULAR', { shouldValidate: true })}
                      className={`auth-selection-card p-4 rounded-xl text-left transition-all relative group ${
                        watchUserType === 'REGULAR' ? 'active' : ''
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg bg-[rgba(var(--brand-primary-strong-rgb),0.18)] flex items-center justify-center mb-3 selection-icon">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                      <span className="auth-heading font-bold text-base block mb-1">Fashion Lover</span>
                      <p className="auth-brand-text text-sm font-medium mb-3">Discover & collect</p>
                      
                      {/* Feature List */}
                      <ul className="space-y-2">
                        {['Exclusive drops', 'Connect with designers', 'Create wishlists'].map((feat, i) => (
                           <li key={i} className="auth-subtext flex items-center gap-2 text-xs font-medium">
                             <span className="feature-list-check"><Check className="w-2.5 h-2.5" /></span>
                             {feat}
                           </li>
                        ))}
                      </ul>
                    </button>

                    <button
                      type="button"
                      aria-pressed={watchUserType === 'BRAND'}
                      onClick={() => setValue('userType', 'BRAND', { shouldValidate: true })}
                      className={`auth-selection-card p-4 rounded-xl text-left transition-all relative group ${
                        watchUserType === 'BRAND' ? 'active' : ''
                      }`}
                    >
                      {/* Badge */}
                      <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                         {watchUserType === 'BRAND' && <div className="popular-badge">Popular Choice</div>}
                      </div>

                      <div className="w-10 h-10 rounded-lg bg-[rgba(var(--brand-primary-strong-rgb),0.18)] flex items-center justify-center mb-3 selection-icon relative">
                        <Scissors className="w-5 h-5" />
                        {watchUserType === 'BRAND' && (
                          <Sparkles className="absolute -top-2 -right-2 w-4 h-4 text-[var(--brand-gold)] animate-pulse" />
                        )}
                      </div>
                      <span className="auth-heading font-bold text-base block mb-1">Fashion Brand</span>
                      <p className="auth-brand-text text-sm font-medium mb-3">Sell & showcase</p>

                      {/* Feature List */}
                      <ul className="space-y-2">
                        {['Your own store', 'Analytics dashboard', 'Direct community'].map((feat, i) => (
                           <li key={i} className="auth-subtext flex items-center gap-2 text-xs font-medium">
                             <span className="feature-list-check"><Check className="w-2.5 h-2.5" /></span>
                             {feat}
                           </li>
                        ))}
                      </ul>
                    </button>
                  </div>
                  
                  {/* Progress Teaser */}
                  {watchUserType === 'BRAND' && (
                    <div className="animate-fade-in-up mt-2 p-3 rounded-lg bg-[rgba(var(--brand-gold-rgb),0.1)] border border-[rgba(var(--brand-gold-rgb),0.2)] flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-[var(--brand-gold)] text-black flex items-center justify-center">
                        <ArrowRight className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[var(--brand-gold)] uppercase tracking-wide">Next Step</p>
                        <p className="text-xs text-[var(--text-primary)]/80">Set up your store & customize your brand profile</p>
                      </div>
                    </div>
                  )}
                  <div id="signup-role-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                    {errors.userType && <p className="auth-error-text text-xs ml-1" role="alert">{errors.userType.message}</p>}
                  </div>
                </div>

                {/* Full Name */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid min-w-0 content-start gap-1">
                    <label htmlFor="signup-firstName" className="text-xs font-bold auth-label uppercase tracking-widest ml-1">
                      First Name
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <User className="h-4 w-4 text-[var(--text-secondary)]" />
                      </div>
                      <input
                        id="signup-firstName"
                        aria-invalid={Boolean(errors.firstName)}
                        aria-describedby="signup-firstName-feedback"
                        type="text"
                        autoComplete="given-name"
                        {...register('firstName', { onChange: () => { void trigger('firstName'); } })}
                        placeholder="John"
                        className={`auth-input w-full min-h-11 rounded-xl py-2.5 pl-11 pr-10 text-sm ${
                            errors.firstName ? 'error' : ''
                        } ${!errors.firstName && dirtyFields.firstName ? 'success' : ''}`}
                      />
                       <div className={`absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none input-check-icon ${!errors.firstName && dirtyFields.firstName ? 'visible' : ''}`}>
                          <Check className="h-4 w-4" />
                       </div>
                    </div>
                    <div id="signup-firstName-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                      {errors.firstName ? <p className="auth-error-text text-xs ml-1" role="alert">{errors.firstName.message}</p> : null}
                    </div>
                  </div>
                  <div className="grid min-w-0 content-start gap-1">
                    <label htmlFor="signup-lastName" className="text-xs font-bold auth-label uppercase tracking-widest ml-1">
                      Last Name
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <User className="h-4 w-4 text-[var(--text-secondary)]" />
                      </div>
                      <input
                        id="signup-lastName"
                        aria-invalid={Boolean(errors.lastName)}
                        aria-describedby="signup-lastName-feedback"
                        type="text"
                        autoComplete="family-name"
                        {...register('lastName', { onChange: () => { void trigger('lastName'); } })}
                        placeholder="Doe"
                        className={`auth-input w-full min-h-11 rounded-xl py-2.5 pl-11 pr-10 text-sm ${
                            errors.lastName ? 'error' : ''
                        } ${!errors.lastName && dirtyFields.lastName ? 'success' : ''}`}
                      />
                       <div className={`absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none input-check-icon ${!errors.lastName && dirtyFields.lastName ? 'visible' : ''}`}>
                          <Check className="h-4 w-4" />
                       </div>
                    </div>
                    <div id="signup-lastName-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                      {errors.lastName ? <p className="auth-error-text text-xs ml-1" role="alert">{errors.lastName.message}</p> : null}
                    </div>
                  </div>
                </div>

                {/* Brand Full Name - Only for Brand accounts */}
                {watchUserType === 'BRAND' && (
                  <div className="grid min-w-0 content-start gap-1">
                    <label htmlFor="signup-brandFullName" className="text-xs font-bold auth-label uppercase tracking-widest ml-1">
                      Brand Full Name
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Scissors className="h-4 w-4 text-[var(--text-secondary)]" />
                      </div>
                      <input
                        id="signup-brandFullName"
                        aria-invalid={Boolean(errors.brandFullName)}
                        aria-describedby="signup-brandFullName-feedback"
                        type="text"
                        autoComplete="organization"
                        {...register('brandFullName')}
                        placeholder="Your Brand Name"
                        className="auth-input w-full min-h-11 rounded-xl py-2.5 pl-11 pr-4 text-sm"
                      />
                    </div>
                    <div id="signup-brandFullName-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                      {errors.brandFullName ? <p className="auth-error-text text-xs ml-1" role="alert">{errors.brandFullName.message}</p> : null}
                    </div>
                  </div>
                )}

                {/* Email */}
                <div className="grid min-w-0 content-start gap-1">
                  <label htmlFor="signup-email" className="text-xs font-bold auth-label uppercase tracking-widest ml-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Mail className="auth-field-icon h-4 w-4" />
                    </div>
                    <input
                      id="signup-email"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby="signup-email-feedback"
                      type="email"
                      autoComplete="email"
                      {...register('email')}
                      placeholder="name@example.com"
                      className={`auth-input w-full min-h-11 rounded-xl py-2.5 pl-11 pr-10 text-sm ${
                        errors.email ? 'error' : ''
                      } ${!errors.email && dirtyFields.email ? 'success' : ''}`}
                    />
                    <div className={`absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none input-check-icon ${!errors.email && dirtyFields.email ? 'visible' : ''}`}>
                       <Check className="h-4 w-4" />
                    </div>
                  </div>
                  <div id="signup-email-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                    {errors.email ? <p className="auth-error-text text-xs ml-1" role="alert">{errors.email.message}</p> : null}
                  </div>
                </div>

                {/* Password */}
                <div className="grid min-w-0 content-start gap-1">
                  <label htmlFor="signup-password" className="text-xs font-bold auth-label uppercase tracking-widest ml-1">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Lock className="auth-field-icon h-4 w-4" />
                    </div>
                    <input
                      id="signup-password"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby="signup-password-feedback signup-password-policy"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      {...register('password')}
                      minLength={PASSWORD_POLICY_MIN_LENGTH}
                      placeholder="••••••••"
                      className={`auth-input w-full min-h-11 rounded-xl py-2.5 pl-11 pr-12 text-sm ${
                        errors.password ? 'error' : ''
                      }`}
                    />
                    <button
                      type="button"
                      className="auth-field-toggle absolute inset-y-0 right-0 my-1 mr-1 px-3 flex items-center"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <PasswordPolicyFeedback
                    id="signup-password-policy"
                    password={watchPassword}
                   
                  />
                  <div id="signup-password-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                    {errors.password ? <p className="auth-error-text text-xs ml-1" role="alert">{errors.password.message}</p> : null}
                  </div>
                </div>

                {/* Confirm Password */}
                <div className="grid min-w-0 content-start gap-1">
                  <label htmlFor="signup-confirmPassword" className="text-xs font-bold auth-label uppercase tracking-widest ml-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Lock className="auth-field-icon h-4 w-4" />
                    </div>
                    <input
                      id="signup-confirmPassword"
                      aria-invalid={Boolean(errors.confirmPassword)}
                      aria-describedby="signup-confirmPassword-feedback"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      {...register('confirmPassword')}
                      minLength={PASSWORD_POLICY_MIN_LENGTH}
                      placeholder="••••••••"
                      className={`auth-input w-full min-h-11 rounded-xl py-2.5 pl-11 pr-12 text-sm ${
                        errors.confirmPassword
                          ? 'error'
                          : watchConfirmPassword && watchPassword === watchConfirmPassword
                            ? 'success'
                            : ''
                      }`}
                    />
                    <button
                      type="button"
                      className="auth-field-toggle absolute inset-y-0 right-0 my-1 mr-1 px-3 flex items-center"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div id="signup-confirmPassword-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                    {errors.confirmPassword ? <p className="auth-error-text text-xs ml-1" role="alert">{errors.confirmPassword.message}</p> : <PasswordMatchFeedback password={watchPassword} confirmPassword={watchConfirmPassword} />}
                  </div>
                </div>

                {/* Terms Agreement */}
                <div className="grid gap-1">
                  <div className="flex items-start gap-3">
                    <input
                      id="agree-terms"
                      aria-invalid={Boolean(errors.agreeTerms)}
                      aria-describedby="signup-terms-feedback"
                      type="checkbox"
                      {...register('agreeTerms')}
                      className="auth-checkbox mt-0.5"
                    />
                    <label htmlFor="agree-terms" className="auth-muted text-sm cursor-pointer select-none leading-tight">
                      I agree to the{' '}
                      <Link to="/terms" className="auth-hover-strong text-[var(--brand-accent)] transition-colors">
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link to="/privacy" className="auth-hover-strong text-[var(--brand-accent)] transition-colors">
                        Privacy Policy
                      </Link>
                    </label>
                  </div>
                  <div id="signup-terms-feedback" className="min-h-4 break-words text-xs leading-4" aria-live="polite">
                    {errors.agreeTerms && <p className="auth-error-text text-xs ml-1" role="alert">{errors.agreeTerms.message}</p>}
                  </div>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="auth-btn-primary w-full min-h-11 py-2.5 rounded-xl text-sm font-medium tracking-wide"
                >
                  {isLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <MuseLoader size={16} />
                      Creating Account...
                    </span>
                  ) : (
                    'Continue'
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="auth-hairline w-full border-t"></div>
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="auth-divider-text px-4">Or sign up with</span>
                </div>
              </div>

              {/* Social Sign Up */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <GoogleSignInOverlayButton
                  label="Google"
                  loading={googleLoading}
                  context="signup"
                  onToken={(token) => void handleGoogleToken(token)}
                  onError={handleGoogleError}
                  testId="signup-google-button"
                />
                <button
                  type="button"
                  onClick={handleAppleComingSoon}
                  className="auth-social-btn flex items-center justify-center gap-3 py-3 rounded-xl text-sm font-medium group"
                  aria-label="Apple signup coming soon"
                >
                  <AppleLogoIcon />
                  <span className="group-hover:text-[#D4AF37] transition-colors">Apple</span>
                </button>
              </div>

              {!env.google.configured && (
                <p className="auth-warn-text mt-3 text-center text-xs">
                  Google signup needs VITE_GOOGLE_CLIENT_ID in this environment.
                </p>
              )}

              {/* Sign In Link */}
              <div className="mt-6 text-center">
                <p className="text-sm auth-muted">
                  Already have an account?{' '}
                  <Link to="/login" className="auth-hover-strong font-medium transition-colors ml-1 text-[var(--brand-accent)]">
                    Sign In
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SignUpPage;
