import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';

import './styles/web-fonts.css';
import './styles/color-palette.css';
import './index.css';
import './styles/interaction.css';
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
import { STALE_BUNDLE_SESSION_KEYS, installChunkFailureRecovery, requestStaleChunkReload } from './utils/staleBundle';
import { initSentry } from './observability/sentry';
import { initConsentEffects } from './privacy/thirdPartyLoaders';

initSentry();
initConsentEffects();

initClientDiagnostics();
initBuildVersionGuard();
installChunkFailureRecovery(requestStaleChunkReload);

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
