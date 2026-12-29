/**
 * Playback state: one sound plays at a time, with object URLs cached
 * per sound id so repeated plays don't re-read from IndexedDB.
 */

import { getAudioFromDB } from './db';
import { showToast } from './ui';

let currentAudio: HTMLAudioElement | undefined;
let currentPlayingId: string | undefined;
let currentPlayingButton: HTMLButtonElement | undefined;

const audioCache = new Map<string, string>();

export const getCurrentPlayingId = (): string | undefined => currentPlayingId;

/** Called when the board re-renders while a sound is playing. */
export const setCurrentPlayingButton = (button: HTMLButtonElement): void => {
  currentPlayingButton = button;
};

export const stopCurrentAudio = (): void => {
  if (currentAudio !== undefined) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
  }
  currentPlayingButton?.classList.remove('playing');
  currentPlayingId = undefined;
  currentPlayingButton = undefined;
  currentAudio = undefined;
};

export const playSound = async (id: string, buttonElement: HTMLButtonElement): Promise<void> => {
  try {
    // Clicking the currently playing sound stops it.
    if (currentPlayingId === id && currentAudio !== undefined && !currentAudio.paused) {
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

    currentAudio = new Audio(audioUrl);
    currentPlayingId = id;
    currentPlayingButton = buttonElement;

    buttonElement.classList.add('playing');

    currentAudio.addEventListener('ended', () => {
      // Double check we haven't switched sounds since this one started.
      if (currentPlayingId === id) {
        buttonElement.classList.remove('playing');
        currentPlayingId = undefined;
        currentPlayingButton = undefined;
      }
    });

    currentAudio.play().catch((error: unknown) => {
      console.error('Playback failed:', error);
      showToast('Playback blocked by browser.');
      stopCurrentAudio();
    });
  } catch (error) {
    console.error('Error playing sound:', error);
    stopCurrentAudio();
  }
};

export const releaseAudio = (id: string): void => {
  const audioUrl = audioCache.get(id);
  if (audioUrl !== undefined) {
    URL.revokeObjectURL(audioUrl);
    audioCache.delete(id);
  }
};

export const clearAudioCache = (): void => {
  for (const audioUrl of audioCache.values()) {
    URL.revokeObjectURL(audioUrl);
  }
  audioCache.clear();
};
