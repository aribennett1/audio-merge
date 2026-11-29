export const MODEL_REVISION = '1939ad2a8e416c0acfeecc08a694d14ef25f2231';
export const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
export const VOICE = 'am_michael'; // Provisional until human listening acceptance.
export const SPEED = 1;
export const PRONUNCIATION_VERSION = '1';
export function announcementCacheKey(text, voice = VOICE) {
  return JSON.stringify([text.normalize('NFC'), MODEL_REVISION, voice, SPEED, PRONUNCIATION_VERSION]);
}
