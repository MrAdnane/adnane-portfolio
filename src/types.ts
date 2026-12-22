// Shared shapes for the content API. Every text field that visitors
// read exists in English, French and German.

export type Lang = 'en' | 'fr' | 'de';
export const LANGS: Lang[] = ['en', 'fr', 'de'];

export type I18nText = Record<Lang, string>;
export type I18nList = Record<Lang, string[]>;

export interface Profile {
  name: string;
  headline: I18nText;
  tagline: I18nText;
  about: I18nText;
  availability: I18nText;
  email: string;
  phone: string;
  whatsappEnabled: boolean;
  location: I18nText;
  github: string;
  linkedin: string;
  photoUrl: string;
  // Accent preset id chosen in Admin → Profile (see lib/accents.ts).
  accent: string;
  hasCvEn?: boolean;
  hasCvFr?: boolean;
}

export interface Project {
  id?: number;
  slug: string;
  name: string;
  // Effective image shown publicly (uploaded image wins over path/URL).
  image: string;
  // Stored path/URL underneath an uploaded image (admin editing).
  imagePath?: string;
  hasUploadedImage?: boolean;
  imageAlt: I18nText;
  title: I18nText;
  problem: I18nText;
  features: I18nList;
  challenge: I18nText;
  limits: I18nText;
  stack: string[];
  liveUrl: string;
  codeUrl: string;
  sort: number;
}

export interface SkillGroup {
  id?: number;
  title: I18nText;
  items: string[];
  proof: I18nText;
  sort: number;
}

export interface ExperienceEntry {
  id?: number;
  period: I18nText;
  title: I18nText;
  place: string;
  kind: 'training' | 'internship' | 'job';
  detail: I18nText;
  sort: number;
}

export interface EducationEntry {
  id?: number;
  period: I18nText;
  title: I18nText;
  place: I18nText;
  detail: I18nText;
  sort: number;
}

export interface LanguageLevel {
  id?: number;
  name: I18nText;
  level: I18nText;
  sort: number;
}

export interface Certification {
  id?: number;
  name: I18nText;
  issuer: string;
  date: I18nText;
  // Optional real certificate image; when absent an issuer medallion
  // is shown instead — never a fabricated certificate picture.
  imageUrl?: string;
  imagePath?: string;
  hasUploadedImage?: boolean;
  sort: number;
}

export interface Content {
  profile: Profile;
  projects: Project[];
  skills: SkillGroup[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  languages: LanguageLevel[];
  certifications: Certification[];
}

export interface AdminMessage {
  id: number;
  name: string;
  email: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}
