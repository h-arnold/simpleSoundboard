/**
Entry point: wires up all UI events and initializes the app.
Module scripts are deferred, so the DOM is ready when this runs.
*/

import { closeDeleteModal, executeDeleteSound, renderBoard, toggleEditMode } from './board';
import { addSound, DEFAULT_TITLE, getCurrentTitle, loadConfig, saveTitle } from './config';
import { initDB, saveAudioToDB } from './database';
import {
  addModal,
  addSoundForm,
  audioFileInput,
  cancelButton,
  cancelDeleteButton,
  closeModalButton,
  confirmDeleteButton,
  connectDeckButton,
  deleteModal,
  dropZone,
  emojiPicker,
  emojiPreview,
  exportButton,
  fileNameDisplay,
  importFileInput,
  openModalButton,
  saveButton,
  soundColor,
  soundEmoji,
  soundLabel,
  titleDisplayContainer,
  titleInput,
  toggleEditButton,
} from './dom';
import { connectStreamDeck } from './streamdeck';
import { exportBoard, importBoard } from './transfer';
import { showToast } from './ui';

// --- Title editing ---

const enableTitleEdit = (): void => {
  titleDisplayContainer.classList.add('hidden');
  titleInput.classList.remove('hidden');
  titleInput.focus();
  titleInput.select();
};

const saveTitleEdit = (): void => {
  const newTitle = titleInput.value.trim() || DEFAULT_TITLE;
  saveTitle(newTitle);
  titleInput.classList.add('hidden');
  titleDisplayContainer.classList.remove('hidden');
};

titleDisplayContainer.addEventListener('click', enableTitleEdit);
titleInput.addEventListener('blur', saveTitleEdit);
titleInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    titleInput.blur();
  }
  if (event.key !== 'Escape') {
    return;
  }

  titleInput.value = getCurrentTitle();
  titleInput.blur();
});

// --- Add sound modal ---

const EMOJI_CHOICES = [
  '🔊',
  '🎵',
  '🎶',
  '🎸',
  '🥁',
  '🎺',
  '🎻',
  '📢',
  '📣',
  '🔔',
  '🎉',
  '🎊',
  '👏',
  '🙌',
  '👍',
  '👎',
  '❤️',
  '🔥',
  '💯',
  '⚡',
  '🌟',
  '✅',
  '❌',
  '❓',
  '❗',
  '💡',
  '😂',
  '😮',
  '😢',
  '😡',
  '🤔',
  '👀',
];

const updateEmojiPreview = (): void => {
  const emoji = soundEmoji.value.trim();
  emojiPreview.textContent = emoji === '' ? '🔊' : emoji;
  for (const button of emojiPicker.querySelectorAll('button')) {
    const isSelected = button.textContent === emoji;
    button.classList.toggle('ring-2', isSelected);
    button.classList.toggle('ring-indigo-400', isSelected);
  }
};

for (const emoji of EMOJI_CHOICES) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = emoji;
  button.className = 'text-xl p-1 rounded hover:bg-slate-700 transition-colors';
  button.addEventListener('click', () => {
    soundEmoji.value = emoji;
    updateEmojiPreview();
  });
  emojiPicker.append(button);
}

soundEmoji.addEventListener('input', updateEmojiPreview);

const openModal = (): void => {
  addSoundForm.reset();
  fileNameDisplay.classList.add('hidden');
  fileNameDisplay.textContent = '';
  updateEmojiPreview();
  addModal.classList.remove('hidden');
};

const closeModal = (): void => {
  addModal.classList.add('hidden');
};

const addNewSound = async (event: SubmitEvent): Promise<void> => {
  event.preventDefault();
  const label = soundLabel.value.trim();
  const color = soundColor.value;
  const emoji = soundEmoji.value.trim() || '🔊';
  const file = audioFileInput.files?.item(0);

  if (!file) {
    showToast('Please select an audio file.');
    return;
  }

  saveButton.disabled = true;
  saveButton.innerHTML = `
    <svg class="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg> Saving...`;

  try {
    const uniqueId = `sound_${Date.now()}_${crypto.randomUUID()}`;
    await saveAudioToDB(uniqueId, file);
    addSound({ id: uniqueId, label, color, emoji });

    closeModal();
    renderBoard();
    showToast('Sound added!');
  } catch (error) {
    console.error('Error saving sound:', error);
    showToast('Failed to save. Storage might be full.');
  } finally {
    saveButton.disabled = false;
    saveButton.innerHTML = 'Save Sound';
  }
};

// --- File selection (picker + drag & drop) ---

const handleFileSelect = (file: File | undefined): void => {
  if (file) {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    audioFileInput.files = dataTransfer.files;

    fileNameDisplay.textContent = `Selected: ${file.name}`;
    fileNameDisplay.classList.remove('hidden');
  } else {
    fileNameDisplay.classList.add('hidden');
  }
};

// --- Event bindings ---

openModalButton.addEventListener('click', openModal);
closeModalButton.addEventListener('click', closeModal);
cancelButton.addEventListener('click', closeModal);
toggleEditButton.addEventListener('click', toggleEditMode);
addSoundForm.addEventListener('submit', addNewSound);

cancelDeleteButton.addEventListener('click', closeDeleteModal);
confirmDeleteButton.addEventListener('click', executeDeleteSound);

exportButton.addEventListener('click', exportBoard);
importFileInput.addEventListener('change', importBoard);

connectDeckButton.addEventListener('click', connectStreamDeck);

audioFileInput.addEventListener('change', () => {
  handleFileSelect(audioFileInput.files?.[0]);
});

addModal.addEventListener('click', (event) => {
  if (event.target === addModal) {
    closeModal();
  }
});

deleteModal.addEventListener('click', (event) => {
  if (event.target === deleteModal) {
    closeDeleteModal();
  }
});

// Drag and drop onto the drop zone.
for (const eventName of ['dragenter', 'dragover', 'dragleave', 'drop']) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
}

for (const eventName of ['dragenter', 'dragover']) {
  dropZone.addEventListener(eventName, () => {
    dropZone.classList.add('border-indigo-500', 'bg-slate-800');
  });
}

for (const eventName of ['dragleave', 'drop']) {
  dropZone.addEventListener(eventName, () => {
    dropZone.classList.remove('border-indigo-500', 'bg-slate-800');
  });
}

dropZone.addEventListener('drop', (event) => {
  const file = event.dataTransfer?.files.item(0);
  if (file) {
    handleFileSelect(file);
  }
});

// --- Initialize app ---

try {
  await initDB();
  loadConfig();
  renderBoard();
} catch {
  document.body.innerHTML = `
    <div class="min-h-screen flex items-center justify-center text-center p-6 bg-slate-900 text-white">
      <div>
        <h1 class="text-3xl font-bold mb-4 text-red-500">Storage Error</h1>
        <p>This browser doesn't support local database storage or it is disabled (like in Private/Incognito modes in some browsers).<br>The soundboard cannot run.</p>
      </div>
    </div>
  `;
}
