/**
Board rendering, edit mode, and the delete flow.
*/

import { getSounds, removeSound } from './config';
import { getDeckMappings } from './deckmap';
import { deleteAudioFromDB } from './database';
import { deleteModal, editButtonText, emptyState, grid, toggleEditButton } from './dom';
import {
  getCurrentPlayingId,
  playSound,
  releaseAudio,
  setCurrentPlayingButton,
  stopCurrentAudio,
} from './player';

const state: { isEditMode: boolean; soundToDeleteId: string | undefined } = {
  isEditMode: false,
  soundToDeleteId: undefined,
};

const soundButtons = new Map<string, HTMLButtonElement>();

/**
The on-screen button for a sound, used to mirror deck-triggered playback.
*/
export const getSoundButton = (id: string): HTMLButtonElement | undefined => soundButtons.get(id);

export const renderBoard = (): void => {
  grid.replaceChildren();
  soundButtons.clear();

  // Show the empty state only when there are no sounds.
  emptyState.classList.toggle('hidden', getSounds().length > 0);

  const deckMappings = new Map(getDeckMappings().map((mapping) => [mapping.soundId, mapping]));

  for (const sound of getSounds()) {
    const button = document.createElement('button');
    button.className = `sound-btn relative flex items-center justify-center p-4 rounded-2xl w-full aspect-square md:aspect-auto md:h-32 text-center text-white font-bold text-lg md:text-xl overflow-hidden group select-none ${
      state.isEditMode ? 'edit-mode-btn edit-mode' : ''
    }`;
    button.style.backgroundColor = sound.color;
    soundButtons.set(sound.id, button);

    const deckMapping = deckMappings.get(sound.id);
    button.title =
      deckMapping === undefined
        ? sound.label
        : `${sound.label} — Stream Deck row ${deckMapping.row + 1}, column ${deckMapping.col + 1}`;

    // Keep the playing state if re-rendering while a sound is playing.
    if (sound.id === getCurrentPlayingId()) {
      button.classList.add('playing');
      setCurrentPlayingButton(button);
    }

    const labelSpan = document.createElement('span');
    labelSpan.textContent = sound.label;
    labelSpan.style.textShadow = '0 2px 4px rgba(0,0,0,0.5)';
    labelSpan.className = 'relative z-10 break-words max-w-full leading-tight pointer-events-none';
    button.append(labelSpan);

    if (sound.emoji !== undefined && sound.emoji !== '') {
      const emojiSpan = document.createElement('span');
      emojiSpan.textContent = sound.emoji;
      emojiSpan.className = 'absolute top-1 left-1 z-10 text-2xl leading-none pointer-events-none';
      button.append(emojiSpan);
    }

    if (state.isEditMode) {
      const deleteOverlay = document.createElement('div');
      deleteOverlay.className =
        'absolute inset-0 bg-red-600/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20 cursor-pointer';
      deleteOverlay.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      `;
      button.append(deleteOverlay);
    }

    button.addEventListener('click', () => {
      if (state.isEditMode) {
        requestDeleteSound(sound.id);
      } else {
        playSound(sound.id, button);
      }
    });

    button.addEventListener('touchstart', (event) => {
      if (state.isEditMode) {
        return;
      }

      event.preventDefault();
      playSound(sound.id, button);
    });

    grid.append(button);
  }
};

export const toggleEditMode = (): void => {
  state.isEditMode = !state.isEditMode;
  if (state.isEditMode) {
    toggleEditButton.classList.replace('bg-slate-700', 'bg-red-600');
    toggleEditButton.classList.replace('hover:bg-slate-600', 'hover:bg-red-500');
    editButtonText.textContent = 'Done';
  } else {
    toggleEditButton.classList.replace('bg-red-600', 'bg-slate-700');
    toggleEditButton.classList.replace('hover:bg-red-500', 'hover:bg-slate-600');
    editButtonText.textContent = 'Edit';
  }
  renderBoard();
};

const requestDeleteSound = (id: string): void => {
  state.soundToDeleteId = id;
  deleteModal.classList.remove('hidden');
};

export const closeDeleteModal = (): void => {
  state.soundToDeleteId = undefined;
  deleteModal.classList.add('hidden');
};

export const executeDeleteSound = async (): Promise<void> => {
  if (state.soundToDeleteId === undefined) {
    return;
  }
  const id = state.soundToDeleteId;
  closeDeleteModal();

  // Stop playback if the playing sound is the one being deleted.
  if (getCurrentPlayingId() === id) {
    stopCurrentAudio();
  }

  removeSound(id);

  try {
    await deleteAudioFromDB(id);
    releaseAudio(id);
  } catch (error) {
    console.error('Error deleting from DB:', error);
  }

  renderBoard();
};
