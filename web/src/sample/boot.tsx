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

/** A store in memory with the shape of the browser's own. */
function memoryStorage(seed: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(seed));
  const store: Storage = {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      items.set(key, String(value));
    },
  };
  return store;
}

/** What the real app keeps in the browser for good (the language, a hidden notice), read once. */
function storedChoices(): Record<string, string> {
  const choices: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      const value = key === null ? null : window.localStorage.getItem(key);
      if (key !== null && value !== null) choices[key] = value;
    }
  } catch {
    // A browser that refuses the store: the sample starts with the defaults.
  }
  return choices;
}

/**
 * The frame of the sample has the address of the real app, so it would share
 * the browser stores with it: the sample would open on the agent, the client
 * and the settings tab the admin last looked at for real, and would write its
 * own fictional ones back. So the sample gets stores of its own, in memory. It
 * starts from the choices of the real app, with the LLM calls and the code
 * steps of a conversation switched on: their checkboxes are controls of
 * permissions in the sample, so they cannot be ticked there.
 */
function separateStores(): void {
  const local = memoryStorage({ ...storedChoices(), 'fm.conversationTrace.calls': '1', 'fm.conversationTrace.steps': '1' });
  const session = memoryStorage();
  Object.defineProperty(window, 'localStorage', { configurable: true, get: () => local });
  Object.defineProperty(window, 'sessionStorage', { configurable: true, get: () => session });
}

/**
 * Starts the web app as the sample of the app (openspec `visual-permissions`,
 * design decisions 3 and 4): fictional data, no sign-in, and no request to the
 * server. It is loaded only at the address of the sample, so the fictional
 * data is not part of the normal app.
 */
export function startSample(root: HTMLElement): void {
  document.documentElement.classList.add('sample-root');
  separateStores();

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
