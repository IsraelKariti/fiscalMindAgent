import React from 'react';
import ReactDOM from 'react-dom/client';
import { configureSampleApi } from '../api';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { I18nProvider } from '../i18n';
import { FIXTURES } from './fixtures';
import { SampleApp } from './SampleApp';
import { sampleReply } from './sampleTransport';

/** A live stream that never opens: the sample has nothing to listen to. */
class NoEventSource extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  readonly readyState = 0;
  onmessage: null = null;
  onerror: null = null;
  onopen: null = null;
  close(): void {}
}

/**
 * Starts the web app as the sample of the app (openspec `visual-permissions`,
 * design decisions 3 and 4): fictional data, no sign-in, and no request to the
 * server. It is loaded only at the address of the sample, so the fictional
 * data is not part of the normal app.
 */
export function startSample(root: HTMLElement): void {
  document.documentElement.classList.add('sample-root');

  configureSampleApi((path, method) => {
    const reply = sampleReply(FIXTURES, path, method);
    // A screen asked for something the sample has no fictional answer for: the walk of the sample (npm run check:permission-sample) reads this line.
    if (reply.status === 404) console.warn(`[sample] no fixture: ${path}`);
    return reply;
  });
  // The net under a screen that sends a request of its own: nothing leaves the browser.
  window.fetch = async () => new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
  (window as unknown as { EventSource: unknown }).EventSource = NoEventSource;

  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <I18nProvider>
        <ErrorBoundary>
          <SampleApp />
        </ErrorBoundary>
      </I18nProvider>
    </React.StrictMode>,
  );
}
