/**
Shared diagnostics for hardware testing. Load the app with ?deckDebug=1 in the
URL to enable debug logging from the stream deck and playback modules.
*/
const ENABLED = new URLSearchParams(globalThis.location.search).has('deckDebug');

export const debugLog = (tag: string, ...arguments_: unknown[]): void => {
  if (ENABLED) {
    console.log(`[${tag}]`, ...arguments_);
  }
};
