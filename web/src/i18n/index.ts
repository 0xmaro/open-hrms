import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import { ar } from './ar';

const KEY = 'mawrid.lang';
const initial = (localStorage.getItem(KEY) as 'ar' | 'en' | null) ?? (navigator.language.startsWith('en') ? 'en' : 'ar');

function applyDir(lng: string) {
  document.documentElement.lang = lng;
  document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr';
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});
applyDir(initial);
i18n.on('languageChanged', applyDir);

export function setLanguage(lng: 'ar' | 'en') {
  localStorage.setItem(KEY, lng);
  void i18n.changeLanguage(lng);
}

export default i18n;
