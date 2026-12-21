import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';

import './styles/web-fonts.css';
import './index.css';
import App from './App';
import { RealtimeProvider } from './realtime';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { UploadLimitsProvider } from './context/UploadLimitsContext';
import { Provider } from 'react-redux';
import { store } from './store';
import { QueryProvider } from './query/QueryProvider';
import RootErrorBoundary, { removeBootSplash } from './components/RootErrorBoundary';
import { initClientDiagnostics } from './utils/clientDiagnostics';
import { initBuildVersionGuard } from './utils/buildVersionGuard';
import { STALE_BUNDLE_SESSION_KEYS, installChunkFailureRecovery } from './utils/staleBundle';
import { initSentry } from './observability/sentry';
import { initConsentEffects } from './privacy/thirdPartyLoaders';

initSentry();
initConsentEffects();

const STALE_CHUNK_RELOAD_KEY = 'vite:preloadError:reloadedAt';

initClientDiagnostics();
initBuildVersionGuard();

const reloadForStaleChunks = (): boolean => {
  const last = Number(sessionStorage.getItem(STALE_CHUNK_RELOAD_KEY) || 0);
  if (Date.now() - last <= 10_000) {
    return false;
  }
  sessionStorage.setItem(STALE_CHUNK_RELOAD_KEY, String(Date.now()));
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
  return true;
};

installChunkFailureRecovery(reloadForStaleChunks);

const BootSplashCleanup: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    removeBootSplash();
    for (const key of Object.values(STALE_BUNDLE_SESSION_KEYS)) {
      try {
        sessionStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
  }, []);
  return <>{children}</>;
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root was not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <BootSplashCleanup>
        <Provider store={store}>
          <QueryProvider>
            <RealtimeProvider>
              <ThemeProvider>
                <LanguageProvider>
                  <UploadLimitsProvider>
                    <App />
                  </UploadLimitsProvider>
                </LanguageProvider>
              </ThemeProvider>
            </RealtimeProvider>
          </QueryProvider>
        </Provider>
      </BootSplashCleanup>
    </RootErrorBoundary>
  </React.StrictMode>,
);
