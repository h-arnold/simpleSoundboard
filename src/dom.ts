/**
Typed lookups for the static elements in index.html.
Throws at startup if the markup and these selectors drift apart.
*/
const getElement = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`Missing element: ${selector}`);
  }
  return element;
};

export const grid = getElement<HTMLDivElement>('#soundGrid');
export const emptyState = getElement<HTMLDivElement>('#emptyState');

export const addModal = getElement<HTMLDivElement>('#addModal');
export const addSoundForm = getElement<HTMLFormElement>('#addSoundForm');
export const soundLabel = getElement<HTMLInputElement>('#soundLabel');
export const soundColor = getElement<HTMLInputElement>('#soundColor');
export const soundEmoji = getElement<HTMLInputElement>('#soundEmoji');
export const emojiPreview = getElement<HTMLDivElement>('#emojiPreview');
export const emojiPicker = getElement<HTMLDivElement>('#emojiPicker');
export const audioFileInput = getElement<HTMLInputElement>('#audioFile');
export const fileNameDisplay = getElement<HTMLParagraphElement>('#fileNameDisplay');
export const dropZone = getElement<HTMLLabelElement>('#dropZone');
export const saveButton = getElement<HTMLButtonElement>('#saveBtn');
export const openModalButton = getElement<HTMLButtonElement>('#openModalBtn');
export const closeModalButton = getElement<HTMLButtonElement>('#closeModalBtn');
export const cancelButton = getElement<HTMLButtonElement>('#cancelBtn');

export const deleteModal = getElement<HTMLDivElement>('#deleteModal');
export const cancelDeleteButton = getElement<HTMLButtonElement>('#cancelDeleteBtn');
export const confirmDeleteButton = getElement<HTMLButtonElement>('#confirmDeleteBtn');

export const toggleEditButton = getElement<HTMLButtonElement>('#toggleEditBtn');
export const editButtonText = getElement<HTMLSpanElement>('#editBtnText');

export const titleDisplayContainer = getElement<HTMLDivElement>('#titleDisplayContainer');
export const boardTitle = getElement<HTMLHeadingElement>('#boardTitle');
export const titleInput = getElement<HTMLInputElement>('#titleInput');

export const exportButton = getElement<HTMLButtonElement>('#exportBtn');
export const importFileInput = getElement<HTMLInputElement>('#importFileInput');

export const loadingOverlay = getElement<HTMLDivElement>('#loadingOverlay');
export const loadingText = getElement<HTMLHeadingElement>('#loadingText');

export const toast = getElement<HTMLDivElement>('#toast');
export const toastMessage = getElement<HTMLSpanElement>('#toastMsg');

export const connectDeckButton = getElement<HTMLButtonElement>('#connectDeckBtn');
