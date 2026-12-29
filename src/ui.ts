import { loadingOverlay, loadingText, toast, toastMessage } from './dom';

export const showToast = (message: string): void => {
  toastMessage.textContent = message;
  toast.classList.remove('translate-y-20', 'opacity-0');
  setTimeout(() => {
    toast.classList.add('translate-y-20', 'opacity-0');
  }, 3000);
};

export const showLoading = (text: string): void => {
  loadingText.textContent = text;
  loadingOverlay.classList.remove('hidden');
};

export const hideLoading = (): void => {
  loadingOverlay.classList.add('hidden');
};
