/**
Playback state: one sound plays at a time, with object URLs cached
per sound id so repeated plays don't re-read from IndexedDB.
*/

import { getAudioFromDB } from './database';
import { debugLog } from './debug';
import { showToast } from './ui';

const state: {
  currentAudio: HTMLAudioElement | undefined;
  currentPlayingId: string | undefined;
  currentPlayingButton: HTMLButtonElement | undefined;
  /**
  Sound whose playSound() call is still loading audio from IndexedDB.
  */
  pendingPlayId: string | undefined;
  /**
  Incremented on every stop or new play request; in-flight playSound() calls
  compare against it so a superseded call never starts audio afterwards.
  */
  generation: number;
} = {
  currentAudio: undefined,
  currentPlayingId: undefined,
  currentPlayingButton: undefined,
  pendingPlayId: undefined,
  generation: 0,
};

const audioCache = new Map<string, string>();

type PlaybackChangeListener = (playingId: string | undefined) => void;

const playbackChangeListeners = new Set<PlaybackChangeListener>();

/**
Register a listener fired whenever the playing sound starts or stops.
*/
export const onPlaybackChange = (listener: PlaybackChangeListener): (() => void) => {
  playbackChangeListeners.add(listener);
  return () => {
    playbackChangeListeners.delete(listener);
  };
};

const notifyPlaybackChange = (): void => {
  for (const listener of playbackChangeListeners) {
    listener(state.currentPlayingId);
  }
};

export const getCurrentPlayingId = (): string | undefined => state.currentPlayingId;

/**
Called when the board re-renders while a sound is playing.
*/
export const setCurrentPlayingButton = (button: HTMLButtonElement): void => {
  state.currentPlayingButton = button;
};

export const stopCurrentAudio = (): void => {
  state.generation += 1;
  state.pendingPlayId = undefined;
  if (state.currentAudio !== undefined) {
    state.currentAudio.pause();
    state.currentAudio.currentTime = 0;
  }
  state.currentPlayingButton?.classList.remove('playing');
  state.currentPlayingId = undefined;
  state.currentPlayingButton = undefined;
  state.currentAudio = undefined;
  notifyPlaybackChange();
};

export const playSound = async (id: string, buttonElement?: HTMLButtonElement): Promise<void> => {
  // Pressing the same sound again stops it — whether it is already playing or
  // still loading (physical deck keys can be pressed faster than the
  // IndexedDB read completes).
  if (
    state.pendingPlayId === id ||
    (state.currentPlayingId === id &&
      state.currentAudio !== undefined &&
      !state.currentAudio.paused)
  ) {
    debugLog('player', 'toggle off', id);
    stopCurrentAudio();
    return;
  }

  stopCurrentAudio();
  state.pendingPlayId = id;
  const generation = state.generation;

  try {
    let audioUrl = audioCache.get(id);

    if (audioUrl === undefined) {
      const blob = await getAudioFromDB(id);
      if (generation !== state.generation) {
        return;
      }
      if (blob === undefined) {
        state.pendingPlayId = undefined;
        showToast('Audio missing. Try re-uploading.');
        return;
      }
      audioUrl = URL.createObjectURL(blob);
      audioCache.set(id, audioUrl);
    }

    const audio = new Audio(audioUrl);
    state.currentAudio = audio;
    state.currentPlayingId = id;
    state.currentPlayingButton = buttonElement;
    state.pendingPlayId = undefined;

    buttonElement?.classList.add('playing');
    notifyPlaybackChange();

    audio.addEventListener('ended', () => {
      // Double check we haven't switched sounds since this one started.
      if (state.currentPlayingId !== id) {
        return;
      }

      buttonElement?.classList.remove('playing');
      state.currentPlayingId = undefined;
      state.currentPlayingButton = undefined;
      debugLog('player', 'ended', id);
      notifyPlaybackChange();
    });

    try {
      await audio.play();
      debugLog('player', 'playing', { id, duration: audio.duration });
    } catch (error) {
      if (generation !== state.generation) {
        return;
      }
      console.error('Playback failed:', error);
      showToast('Playback blocked by browser.');
      stopCurrentAudio();
    }
  } catch (error) {
    if (generation !== state.generation) {
      return;
    }
    console.error('Error playing sound:', error);
    stopCurrentAudio();
  }
};

export const releaseAudio = (id: string): void => {
  const audioUrl = audioCache.get(id);
  if (audioUrl === undefined) {
    return;
  }

  URL.revokeObjectURL(audioUrl);
  audioCache.delete(id);
};

export const clearAudioCache = (): void => {
  for (const audioUrl of audioCache.values()) {
    URL.revokeObjectURL(audioUrl);
  }
  audioCache.clear();
};
