import type { Locale } from '@/types/domain';
import { legalBg } from './bg';
import { legalEn } from './en';
import type { LegalContent } from './types';

export const legalContent = (locale: Locale): LegalContent => (locale === 'en' ? legalEn : legalBg);
export type { LegalContent } from './types';
