/**
Stream Deck (Streonor S15) connection via WebHID, using the
@h-arnold/streonor-s15-webhid driver. Key-to-sound mapping is not
implemented yet; key events are logged to the console for now.
*/

import { S15Error, StreonorS15 } from '@h-arnold/streonor-s15-webhid';
import { connectDeckButton } from './dom';
import { showToast } from './ui';

const state: { deck: StreonorS15 | undefined } = {
  deck: undefined,
};

const setConnectedState = (isConnected: boolean): void => {
  connectDeckButton.textContent = isConnected ? '🟢' : '🔌';
  connectDeckButton.title = isConnected ? 'Stream Deck connected' : 'Connect Stream Deck';
  connectDeckButton.classList.toggle('bg-green-700', isConnected);
  connectDeckButton.classList.toggle('hover:bg-green-600', isConnected);
  connectDeckButton.classList.toggle('bg-slate-700', !isConnected);
  connectDeckButton.classList.toggle('hover:bg-slate-600', !isConnected);
};

const setupDeck = (deck: StreonorS15): void => {
  state.deck = deck;

  deck.onKey((event) => {
    console.log('Deck key event:', event);
  });

  deck.onDisconnect(() => {
    setConnectedState(false);
    showToast('Stream Deck disconnected.');
  });

  deck.onReconnect(() => {
    setConnectedState(true);
    showToast('Stream Deck reconnected!');
  });

  deck.onError((error) => {
    console.error('Stream Deck background error:', error);
  });

  setConnectedState(true);
  showToast('Stream Deck connected!');
};

export const connectStreamDeck = (): void => {
  if (state.deck?.opened === true) {
    showToast('Stream Deck is already connected.');
    return;
  }

  // request() must be called directly in this click task, before any
  // asynchronous work, so the browser preserves user activation for the
  // WebHID device chooser.
  const request = StreonorS15.request();

  void request.then(setupDeck).catch((error: unknown) => {
    console.error('Failed to connect Stream Deck:', error);
    const detail = error instanceof S15Error ? ` ${error.message}` : '';
    showToast(`Stream Deck connection failed.${detail}`);
  });
};
