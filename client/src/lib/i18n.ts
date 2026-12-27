import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import enCommon from '../locales/en/common.json';
import hiCommon from '../locales/hi/common.json';
import enNav from '../locales/en/nav.json';
import hiNav from '../locales/hi/nav.json';
import enDashboard from '../locales/en/dashboard.json';
import hiDashboard from '../locales/hi/dashboard.json';
import enChatbot from '../locales/en/chatbot.json';
import hiChatbot from '../locales/hi/chatbot.json';
import enAnalytics from '../locales/en/analytics.json';
import hiAnalytics from '../locales/hi/analytics.json';
import enOffline from '../locales/en/offline.json';
import hiOffline from '../locales/hi/offline.json';

export const LANGUAGE_STORAGE_KEY = 'campusly_lang';

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        common: enCommon,
        nav: enNav,
        dashboard: enDashboard,
        chatbot: enChatbot,
        analytics: enAnalytics,
        offline: enOffline,
      },
      hi: {
        common: hiCommon,
        nav: hiNav,
        dashboard: hiDashboard,
        chatbot: hiChatbot,
        analytics: hiAnalytics,
        offline: hiOffline,
      },
    },
    fallbackLng: 'en',
    supportedLngs: ['en', 'hi'],
    defaultNS: 'common',
    ns: ['common', 'nav', 'dashboard', 'chatbot', 'analytics', 'offline'],
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
    },
  });

export function formatLocaleDate(
  date: string | Date,
  options?: Intl.DateTimeFormatOptions,
): string {
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(locale, options ?? { dateStyle: 'medium' }).format(d);
}

export function formatLocaleNumber(num: number): string {
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';
  return new Intl.NumberFormat(locale).format(num);
}

export default i18n;
