/**
Stream Deck (Streonor S15) connection via WebHID, using the
@h-arnold/streonor-s15-webhid driver.

Sounds with an emoji are mapped to the deck's 15 main keys in visual reading
order (top-left to bottom-right, see deckmap.ts); sounds without an emoji are
not mapped. Each mapped key shows its sound's emoji on a black background,
turning yellow while that sound plays. Pressing a key toggles playback through
the same code path as clicking the on-screen button: press again to stop, and
starting another sound stops the current one first.
*/

import { MAIN_KEY_IMAGE_SIZE, S15Error, StreonorS15 } from '@h-arnold/streonor-s15-webhid';
import type { S15DeckSnapshot, S15SourceImage } from '@h-arnold/streonor-s15-webhid';
import { getSoundButton } from './board';
import { getSounds, onSoundsChanged } from './config';
import { debugLog } from './debug';
import { getDeckMappings } from './deckmap';
import type { DeckMapping } from './deckmap';
import { connectDeckButton } from './dom';
import { getCurrentPlayingId, onPlaybackChange, playSound } from './player';
import { showToast } from './ui';

const KEY_BACKGROUND = '#000000';
const KEY_BACKGROUND_PLAYING = '#facc15';

const state: {
  deck: StreonorS15 | undefined;
  snapshot: S15DeckSnapshot | undefined;
  mappings: DeckMapping[];
  lastPlayingId: string | undefined;
} = {
  deck: undefined,
  snapshot: undefined,
  mappings: [],
  lastPlayingId: undefined,
};

const setConnectedState = (isConnected: boolean): void => {
  connectDeckButton.textContent = isConnected ? '🟢' : '🔌';
  connectDeckButton.title = isConnected ? 'Stream Deck connected' : 'Connect Stream Deck';
  connectDeckButton.classList.toggle('bg-green-700', isConnected);
  connectDeckButton.classList.toggle('hover:bg-green-600', isConnected);
  connectDeckButton.classList.toggle('bg-slate-700', !isConnected);
  connectDeckButton.classList.toggle('hover:bg-slate-600', !isConnected);
};

const emojiForSound = (soundId: string): string | undefined =>
  getSounds().find((sound) => sound.id === soundId)?.emoji;

/**
Draw one key face: the emoji centered on a black (yellow when playing) background.
*/
const renderKeyCanvas = (emoji: string, isPlaying: boolean): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = MAIN_KEY_IMAGE_SIZE;
  canvas.height = MAIN_KEY_IMAGE_SIZE;
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('2D canvas context unavailable');
  }
  context.fillStyle = isPlaying ? KEY_BACKGROUND_PLAYING : KEY_BACKGROUND;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = '60px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(emoji, canvas.width / 2, canvas.height / 2 + 2);
  return canvas;
};

const setKeyImage = async (mapping: DeckMapping, isPlaying: boolean): Promise<void> => {
  const deck = state.deck;
  const emoji = emojiForSound(mapping.soundId);
  if (emoji === undefined || emoji === '' || deck?.opened !== true) {
    return;
  }
  try {
    await deck.setKeyImage(mapping.wireKey, renderKeyCanvas(emoji, isPlaying));
    debugLog('deck', 'key image written', { wireKey: mapping.wireKey, isPlaying });
  } catch (error) {
    console.error('Failed to update deck key:', error);
  }
};

/**
Repaint every mapped key from the current board and playback state.
*/
const renderAllKeys = async (): Promise<void> => {
  const deck = state.deck;
  if (deck?.opened !== true) {
    return;
  }
  state.mappings = getDeckMappings();
  const playingId = getCurrentPlayingId();
  state.lastPlayingId = playingId;
  try {
    await deck.clearAll();
    const images: S15SourceImage[] = [];
    for (const mapping of state.mappings) {
      const emoji = emojiForSound(mapping.soundId);
      if (emoji === undefined || emoji === '') {
        continue;
      }
      images.push({
        wireKey: mapping.wireKey,
        source: renderKeyCanvas(emoji, mapping.soundId === playingId),
      });
    }
    if (images.length > 0) {
      await deck.setKeyImages(images);
    }
  } catch (error) {
    console.error('Failed to render deck keys:', error);
  }
};

// Repaint the affected keys when playback starts or stops, from any source
// (on-screen click, deck key press, or the audio ending naturally).
onPlaybackChange((playingId) => {
  const previousId = state.lastPlayingId;
  state.lastPlayingId = playingId;
  debugLog('deck', 'playback change', { from: previousId, to: playingId });
  if (previousId === playingId || state.deck?.opened !== true) {
    return;
  }
  const previous = state.mappings.find((mapping) => mapping.soundId === previousId);
  if (previous !== undefined) {
    void setKeyImage(previous, false);
  }
  const current = state.mappings.find((mapping) => mapping.soundId === playingId);
  if (current !== undefined) {
    void setKeyImage(current, true);
  }
});

// Repaint the whole panel when the board changes (add / delete / import).
onSoundsChanged(() => {
  if (state.deck?.opened === true) {
    void renderAllKeys();
  }
});

const initializeDeck = async (deck: StreonorS15): Promise<void> => {
  try {
    await deck.wake();
    await deck.setBrightness(80);
    await renderAllKeys();
  } catch (error) {
    console.error('Failed to initialize Stream Deck:', error);
    showToast('Stream Deck connected, but panel setup failed.');
  }
};

const setupDeck = (deck: StreonorS15): void => {
  state.deck = deck;

  deck.onKey((event) => {
    debugLog('deck', 'key event', { wireKey: event.wireKey, pressed: event.pressed });
    if (!event.pressed) {
      return;
    }
    const mapping = state.mappings.find((candidate) => candidate.wireKey === event.wireKey);
    if (mapping === undefined) {
      debugLog('deck', 'no sound mapped to wire key', event.wireKey);
      return;
    }
    debugLog('deck', 'press mapped to sound', mapping.soundId);
    void playSound(mapping.soundId, getSoundButton(mapping.soundId));
  });

  deck.onDisconnect(() => {
    state.snapshot = deck.captureSnapshot();
    setConnectedState(false);
    showToast('Stream Deck disconnected.');
  });

  deck.onReconnect(() => {
    setConnectedState(true);
    showToast('Stream Deck reconnected!');
    const saved = state.snapshot ?? deck.captureSnapshot();
    void deck
      .restoreSnapshot(saved)
      .then(renderAllKeys)
      .catch((error: unknown) => {
        console.error('Failed to restore Stream Deck panel:', error);
      });
  });

  deck.onError((error) => {
    console.error('Stream Deck background error:', error);
  });

  setConnectedState(true);
  showToast('Stream Deck connected!');

  void initializeDeck(deck);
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
