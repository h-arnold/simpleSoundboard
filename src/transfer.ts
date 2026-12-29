/**
Export/import of the whole board as a JSON file with base64-embedded audio.
*/

import { renderBoard } from './board';
import { DEFAULT_TITLE, getCurrentTitle, getSounds, replaceAllSounds, saveTitle } from './config';
import { clearAudioDB, getAudioFromDB, saveAudioToDB } from './database';
import { importFileInput } from './dom';
import { clearAudioCache, stopCurrentAudio } from './player';
import type { BoardExport, Sound } from './types';
import { hideLoading, showLoading, showToast } from './ui';

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('loadend', () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to convert audio to base64'));
      }
    });
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsDataURL(blob);
  });

export const exportBoard = async (): Promise<void> => {
  const sounds = getSounds();
  if (sounds.length === 0) {
    showToast('The board is empty!');
    return;
  }

  try {
    showLoading('Packaging soundboard...');

    const exportData: BoardExport = {
      version: 1,
      title: getCurrentTitle(),
      sounds: [],
    };

    for (const sound of sounds) {
      const blob = await getAudioFromDB(sound.id);
      if (blob === undefined) {
        continue;
      }

      const audioData = await blobToBase64(blob);
      exportData.sounds.push({ ...sound, audioData });
    }

    const jsonString = JSON.stringify(exportData);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = url;
    const safeName = getCurrentTitle()
      .replaceAll(/[^a-z\d]/gi, '_')
      .toLowerCase();
    anchor.download = `${safeName || 'soundboard'}_backup.json`;

    document.body.append(anchor);
    anchor.click();

    setTimeout(() => {
      anchor.remove();
      URL.revokeObjectURL(url);
    }, 100);

    showToast('Export successful!');
  } catch (error) {
    console.error('Export failed:', error);
    showToast('Failed to export soundboard.');
  } finally {
    hideLoading();
  }
};

export const importBoard = async (): Promise<void> => {
  const file = importFileInput.files?.item(0);
  if (!file) {
    return;
  }

  if (
    !confirm(
      'Importing a backup will erase your current soundboard. Are you sure you want to proceed?',
    )
  ) {
    importFileInput.value = '';
    return;
  }

  try {
    showLoading('Extracting audio files...');
    stopCurrentAudio();

    const text = await file.text();
    const data = JSON.parse(text) as BoardExport;

    if (data.version !== 1 || !Array.isArray(data.sounds)) {
      throw new Error('Invalid format');
    }

    // Clean slate.
    await clearAudioDB();
    clearAudioCache();

    saveTitle(data.title || DEFAULT_TITLE);

    const importedSounds: Sound[] = [];
    for (const sound of data.sounds) {
      if (!sound.audioData) {
        continue;
      }

      // Convert base64 back to a Blob.
      const response = await fetch(sound.audioData);
      const blob = await response.blob();
      await saveAudioToDB(sound.id, blob);

      const imported: Sound = {
        id: sound.id,
        label: sound.label,
        color: sound.color,
      };
      if (sound.emoji !== undefined) {
        imported.emoji = sound.emoji;
      }
      importedSounds.push(imported);
    }

    replaceAllSounds(importedSounds);
    renderBoard();
    showToast('Import successful!');
  } catch (error) {
    console.error('Import failed:', error);
    showToast('Failed to import. The file might be corrupted or incompatible.');
  } finally {
    importFileInput.value = '';
    hideLoading();
  }
};
