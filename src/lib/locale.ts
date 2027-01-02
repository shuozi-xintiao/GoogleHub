import { useSyncExternalStore } from 'react';
import messages from '@/data/ui-locales.json';

export const languages = { zh: '简体中文', en: 'English', ja: '日本語', ko: '한국어', es: 'Español', fr: 'Français' };
const columns = ['en', 'ja', 'ko', 'es', 'fr'];
const preference = 'googlehub.language';
const changeEvent = 'googlehub-language';

function subscribe(refresh: () => void) {
  window.addEventListener(changeEvent, refresh);
  window.addEventListener('languagechange', refresh);
  window.addEventListener('storage', refresh);
  return () => {
    window.removeEventListener(changeEvent, refresh);
    window.removeEventListener('languagechange', refresh);
    window.removeEventListener('storage', refresh);
  };
}

function selection() {
  const value = localStorage.getItem(preference);
  return value && Object.hasOwn(languages, value) ? value : 'system';
}

export function usePreference() {
  return useSyncExternalStore(subscribe, selection, () => 'system');
}

export function setPreference(value: string) {
  localStorage.setItem(preference, value);
  window.dispatchEvent(new Event(changeEvent));
}

function current() {
  const selected = selection();
  const code = selected === 'system' ? navigator.language.split('-')[0] : selected;
  return Object.hasOwn(languages, code) ? code : 'en';
}

export function useLocale() {
  return useSyncExternalStore(subscribe, current, () => 'zh');
}

const translators = Object.fromEntries(Object.keys(languages).map(code => {
  const index = columns.indexOf(code);
  return [code, (text: string) => Object.hasOwn(messages, text)
    ? messages[text as keyof typeof messages][index] ?? text : text];
}));

export function useTranslate() {
  return translators[useLocale()];
}

export function translate(text: string) {
  return translators[typeof window === 'undefined' ? 'zh' : current()](text);
}
