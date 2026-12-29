import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { I18nProvider } from './i18n';
import { SAMPLE_PATH } from './sample/sampleMessages';
import './styles.css';
import './ripple';

const root = document.getElementById('root')!;

if (window.location.pathname === SAMPLE_PATH) {
  // The sample of the app on the page of a person (openspec `visual-permissions`):
  // the same screens with fictional data. Its code and its data load only here.
  void import('./sample/boot').then(({ startSample }) => startSample(root));
} else {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <I18nProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </I18nProvider>
    </React.StrictMode>,
  );
}
