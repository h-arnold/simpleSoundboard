/**
Board metadata (sound list + title) persisted in localStorage.
Audio blobs themselves live in IndexedDB (see database.ts).
*/

import { boardTitle, titleInput } from './dom';
import type { Sound } from './types';

const CONFIG_KEY = 'soundboard_config';
const TITLE_KEY = 'soundboard_title';

export const DEFAULT_TITLE = 'Custom Soundboard';

const state: { sounds: Sound[]; currentTitle: string } = {
  sounds: [],
  currentTitle: DEFAULT_TITLE,
};

const applyTitle = (title: string): void => {
  state.currentTitle = title;
  boardTitle.textContent = title;
  titleInput.value = title;
};

export const getSounds = (): Sound[] => state.sounds;

export const getCurrentTitle = (): string => state.currentTitle;

export const loadConfig = (): void => {
  const savedSounds = localStorage.getItem(CONFIG_KEY);
  if (savedSounds !== null) {
    try {
      state.sounds = JSON.parse(savedSounds) as Sound[];
    } catch {
      state.sounds = [];
    }
  }

  const savedTitle = localStorage.getItem(TITLE_KEY);
  if (savedTitle !== null) {
    applyTitle(savedTitle);
  }
};

export const saveConfig = (): void => {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(state.sounds));
  for (const listener of soundsChangedListeners) {
    listener();
  }
};

type SoundsChangedListener = () => void;

const soundsChangedListeners = new Set<SoundsChangedListener>();

/**
Register a listener fired after the sound list changes and is persisted.
*/
export const onSoundsChanged = (listener: SoundsChangedListener): (() => void) => {
  soundsChangedListeners.add(listener);
  return () => {
    soundsChangedListeners.delete(listener);
  };
};

export const saveTitle = (title: string): void => {
  applyTitle(title);
  localStorage.setItem(TITLE_KEY, title);
};

export const addSound = (sound: Sound): void => {
  state.sounds.push(sound);
  saveConfig();
};

export const removeSound = (id: string): void => {
  state.sounds = state.sounds.filter((sound) => sound.id !== id);
  saveConfig();
};

export const replaceAllSounds = (newSounds: Sound[]): void => {
  state.sounds = newSounds;
  saveConfig();
};
