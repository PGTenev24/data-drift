// Общи помощници за ArcGIS Maps SDK for JavaScript — ползват ги двете карти (основната и редактора на зони).
// Модулът импортира SDK-то, затова се зарежда само в браузъра (през next/dynamic с ssr: false).

import '@arcgis/core/assets/esri/themes/light/main.css';
import Basemap from '@arcgis/core/Basemap.js';
import esriConfig from '@arcgis/core/config.js';
import * as intl from '@arcgis/core/intl.js';
import TileLayer from '@arcgis/core/layers/TileLayer.js';
import BasemapStyle from '@arcgis/core/support/BasemapStyle.js';
import { basemapLanguage, OSM_COPYRIGHT_URL, type Basemap as BasemapConfig } from '@/lib/basemap';
import type { Locale } from '@/types/domain';

/** Тъмна тема: само плочките се обръщат (ефект върху слоя). Зоните, етикетите и атрибуцията — не. */
export const DARK_TILES_EFFECT = 'brightness(0.7) invert(1) contrast(0.9) hue-rotate(200deg) saturate(0.4)';

/** Езикът на бутоните и подсказките на SDK-то (има български преводи). */
export function setArcgisLocale(locale: Locale) {
  intl.setLocale(locale === 'en' ? 'en' : 'bg');
}

/**
 * Подложката от настройката, решена на сървъра (src/lib/basemap.ts):
 * - без ключ → публичният слой World Street Map (само за демо и разработка);
 * - с ключ → официалният стил arcgis/streets на езика на приложението.
 * Атрибуцията (Powered by Esri + източниците на слоя) я показва самото SDK.
 */
export function createBasemap(config: BasemapConfig, locale: Locale): Basemap {
  if (config.kind === 'style') {
    esriConfig.apiKey = config.apiKey;
    return new Basemap({ style: new BasemapStyle({ id: config.styleId, language: basemapLanguage(locale) }) });
  }
  esriConfig.apiKey = null;
  return new Basemap({ baseLayers: [new TileLayer({ url: config.serviceUrl })] });
}

/** Тъмна или светла тема на плочките (ефектът е върху слоевете на подложката). */
export function applyBasemapTheme(basemap: Basemap, dark: boolean) {
  const effect = dark ? DARK_TILES_EFFECT : null;
  const apply = () => basemap.baseLayers.forEach((layer) => ((layer as TileLayer).effect = effect));
  apply();
  // Слоевете на стила се появяват едва след зареждане.
  void basemap.load().then(apply, () => undefined);
}

/**
 * Видима връзка „© OpenStreetMap contributors“ към openstreetmap.org/copyright.
 * Слоят на Esri ползва OSM данни (в атрибуцията на SDK-то е само текст), а границите на зоните в Бургас са от OSM.
 */
export function createOsmCredit(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'map-osm-credit';
  const a = document.createElement('a');
  a.href = OSM_COPYRIGHT_URL;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = '© OpenStreetMap contributors';
  el.append(a);
  return el;
}

/** Мащабът, при който MapView показва даденото приближение (Web Mercator, 96 dpi). */
export const scaleForZoom = (zoom: number) => 591657527.591555 / 2 ** zoom;
