/**
Playback state: one sound plays at a time, with object URLs cached
per sound id so repeated plays don't re-read from IndexedDB.
*/

import { getAudioFromDB } from './database';
import { showToast } from './ui';

const state: {
  currentAudio: HTMLAudioElement | undefined;
  currentPlayingId: string | undefined;
  currentPlayingButton: HTMLButtonElement | undefined;
} = {
  currentAudio: undefined,
  currentPlayingId: undefined,
  currentPlayingButton: undefined,
};

const audioCache = new Map<string, string>();

export const getCurrentPlayingId = (): string | undefined => state.currentPlayingId;

/**
Called when the board re-renders while a sound is playing.
*/
export const setCurrentPlayingButton = (button: HTMLButtonElement): void => {
  state.currentPlayingButton = button;
};

export const stopCurrentAudio = (): void => {
  if (state.currentAudio !== undefined) {
    state.currentAudio.pause();
    state.currentAudio.currentTime = 0;
  }
  state.currentPlayingButton?.classList.remove('playing');
  state.currentPlayingId = undefined;
  state.currentPlayingButton = undefined;
  state.currentAudio = undefined;
};

export const playSound = async (id: string, buttonElement: HTMLButtonElement): Promise<void> => {
  try {
    // Clicking the currently playing sound stops it.
    if (
      state.currentPlayingId === id &&
      state.currentAudio !== undefined &&
      !state.currentAudio.paused
    ) {
      stopCurrentAudio();
      return;
    }

    stopCurrentAudio();

    let audioUrl = audioCache.get(id);

    if (audioUrl === undefined) {
      const blob = await getAudioFromDB(id);
      if (blob === undefined) {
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

    buttonElement.classList.add('playing');

    audio.addEventListener('ended', () => {
      // Double check we haven't switched sounds since this one started.
      if (state.currentPlayingId !== id) {
        return;
      }

      buttonElement.classList.remove('playing');
      state.currentPlayingId = undefined;
      state.currentPlayingButton = undefined;
    });

    try {
      await audio.play();
    } catch (error) {
      console.error('Playback failed:', error);
      showToast('Playback blocked by browser.');
      stopCurrentAudio();
    }
  } catch (error) {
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
