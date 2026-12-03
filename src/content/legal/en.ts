import type { LegalContent } from './types';

export const legalEn: LegalContent = {
  title: 'Legal information',
  intro:
    'Parkni is a demonstration app. This page explains briefly and plainly who owns what, what data we keep, what we store in your browser and the terms of use.',
  updated: 'Last updated: 3 December 2026.',
  tocLabel: 'Contents',
  sections: [
    {
      id: 'copyright',
      title: 'Copyright',
      blocks: [
        { type: 'p', text: '© 2026 Parkni. All rights reserved.' },
        {
          type: 'p',
          text: 'This covers our code, design, texts and logo. Map data belongs to its owners (OpenStreetMap contributors, OpenMapTiles and OpenFreeMap) and is used under their licenses and terms. Zone boundaries taken from public sources belong to their publishers; see [Data sources](/sources).',
        },
        {
          type: 'p',
          text: 'Names of municipalities and operators appear only as plain text to say where data comes from. The app uses none of their logos or trademarks.',
        },
      ],
    },
    {
      id: 'licenses',
      title: 'Sources and licenses',
      blocks: [
        { type: 'h3', text: 'Map' },
        {
          type: 'ul',
          items: [
            'The maps are built with [MapLibre GL JS](https://maplibre.org/) (BSD-3-Clause licence); zone drawing in the admin panel uses [terra-draw](https://github.com/JamesLMilner/terra-draw) (MIT licence). The basemap is [OpenFreeMap](https://openfreemap.org/): free vector tiles in the [OpenMapTiles](https://www.openmaptiles.org/) schema, with no key and no account ([terms](https://openfreemap.org/tos/)). The attribution ("OpenFreeMap © OpenMapTiles Data from © OpenStreetMap contributors") is always visible at the bottom left of the map.',
            'The map data is © OpenStreetMap contributors, used under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/). See [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).',
          ],
        },
        { type: 'h3', text: 'Parking zones' },
        {
          type: 'p',
          text: 'The Burgas zones (Blue zone – Subzone 1…9 and Green zone – Subzone 1…5) follow the official list of Burgas Municipality – ОП "Транспорт" (prices, hours and SMS numbers verified on 3 December 2026); each zone is drawn as a band around the paid streets themselves, using © OpenStreetMap contributors data ([ODbL](https://opendatacommons.org/licenses/odbl/)). The zones in the other seven cities are drawn from public municipal data taken on 1 and 3 December 2026: maps (Sofia, Varna, Plovdiv, Blagoevgrad) or descriptions of the border streets, traced on OpenStreetMap (Stara Zagora, Shumen, Ruse); there, prices, hours and SMS numbers are DEMO. Boundaries are approximate. Details for each zone are on [Data sources](/sources).',
        },
        { type: 'h3', text: 'Open-source software' },
        {
          type: 'p',
          text: 'The app is built on free software, including: @turf/boolean-point-in-polygon and @turf/helpers (point-in-zone checks), Next.js, React, Prisma, next-auth, zod, bcryptjs, the Stripe SDK and the Inter typeface (SIL Open Font License 1.1). The maps use MapLibre GL JS (BSD-3-Clause) and terra-draw (MIT), and their basemap is OpenFreeMap with OpenStreetMap data (ODbL). The full list of production dependencies with versions and licenses is below and is generated automatically.',
        },
        { type: 'licenses' },
      ],
    },
    {
      id: 'privacy',
      title: 'Privacy policy',
      blocks: [
        {
          type: 'p',
          text: 'This policy explains how your personal data is processed under Regulation (EU) 2016/679 (GDPR).',
        },
        { type: 'h3', text: 'Controller' },
        {
          type: 'p',
          text: 'The data controller is Parkni, a demonstration project and not a registered commercial service.',
        },
        { type: 'contact' },
        { type: 'h3', text: 'What we store and why' },
        {
          type: 'ul',
          items: [
            '**Account:** email, name and a password stored only as a hash (bcrypt), never as text. Needed to sign you in and keep your history yours alone.',
            '**Vehicles:** licence plate and an optional nickname. Needed so you can pay for parking for them.',
            '**Parking sessions:** vehicle, zone, payment method, start, end, amount and status. Needed for the active parking, history and receipts.',
            '**Payments:** amount, status, time and, for card payments, a reference from the payment provider. Card details never pass through our server.',
          ],
        },
        { type: 'h3', text: 'Legal basis' },
        {
          type: 'ul',
          items: [
            'Performance of a contract (Art. 6(1)(b) GDPR) for the account, vehicles, parking sessions and payments.',
            'Legitimate interest (Art. 6(1)(f) GDPR) for the security of the service, for example limiting excessive requests per IP address. These counters live only in server memory and are not recorded.',
          ],
        },
        { type: 'h3', text: 'Location (GPS)' },
        {
          type: 'p',
          text: 'Working out which zone you are in happens on your device. When you start parking with a GPS position, the coordinates are sent to the server once, only to check that the car is in or near the chosen zone. They are not stored on the server and do not appear in your history. If you do not share your position you can pick a zone by hand.',
        },
        { type: 'h3', text: 'Recipients and third parties' },
        {
          type: 'ul',
          items: [
            '**OpenFreeMap** (tiles.openfreemap.org) receives only the requests the map needs: the style, tiles, fonts and icons (your IP address, the area of the map you are viewing and the page address (referrer)). The service states that it uses no cookies, registration or keys; we send it no GPS position and no account data. Terms: [openfreemap.org/tos](https://openfreemap.org/tos/).',
            '**Stripe** receives payment data only if card payment is configured. In demonstration mode payments are simulated and nothing is sent anywhere.',
            'Inspectors can see whether a given plate is paid. Municipal admins can see the active parkings in their municipality (plate, zone and times) and summary statistics.',
            'There are no ads, no analytics or tracking tools, and we do not sell data.',
          ],
        },
        { type: 'h3', text: 'Retention' },
        {
          type: 'p',
          text: 'Data is kept while you have an account. A car you remove from your profile stays in the history of its past parkings while the account exists. When you delete your account all data is deleted immediately and irreversibly. This is a demonstration installation with no real payments, so no data is kept for accounting purposes.',
        },
        { type: 'h3', text: 'Your rights' },
        {
          type: 'ul',
          items: [
            'access to your data: you can see it in the app (Profile, Vehicles, History);',
            'rectification: you can edit your vehicles; to change your name or email write to the contact above;',
            'erasure: yourself and immediately from [Settings → Delete my account and data](/settings#account);',
            'portability and restriction of processing: on request to the contact above;',
            'objection to processing based on legitimate interest;',
            'a complaint to the Bulgarian Commission for Personal Data Protection (КЗЛД / CPDP): [cpdp.bg](https://www.cpdp.bg).',
          ],
        },
        { type: 'h3', text: 'How to delete your account' },
        {
          type: 'p',
          text: 'Open [Settings](/settings#account) and press "Delete my account and data". Your account, vehicles and all parking sessions and payments are deleted. If you have an active parking, it is deleted too and an inspector will no longer see it as paid. The app does not affect your real parking arrangement with the municipality.',
        },
      ],
    },
    {
      id: 'storage',
      title: 'Cookies and local storage',
      blocks: [
        {
          type: 'p',
          text: 'We use only what is strictly necessary for the app to work and for settings you chose yourself. We have no advertising, analytics or tracking cookies, so no consent banner is shown. If that ever changes, we will ask for consent first.',
        },
        { type: 'storage' },
      ],
    },
    {
      id: 'terms',
      title: 'Terms of use',
      blocks: [
        {
          type: 'ul',
          items: [
            'Parkni is a **demonstration app**. Payments in it are simulated and no real money is taken.',
            'It is **not an official payment intermediary** and **not an official app of any municipality or parking operator**; it is not affiliated with them.',
            'Prices, working hours and zone boundaries are indicative. The municipality and the signs on the street are the final authority. Check the signs before you really park.',
            'We do not guarantee that the app works without interruption or errors. You use it at your own risk.',
            'To the extent the law allows, we are not liable for fines, damage or lost profit related to using the demo.',
            'Do not use the app for unlawful purposes or try to disrupt its operation.',
          ],
        },
        {
          type: 'p',
          text: 'These terms may change; the date of the last update is at the top of the page.',
        },
      ],
    },
  ],
  storageHead: { name: 'Name', kind: 'Type', purpose: 'Purpose', duration: 'Duration' },
  storage: [
    { name: 'pbg_lang', kind: 'Cookie', purpose: 'Remembers the language you chose. Set only after you pick one.', duration: '1 year' },
    { name: 'authjs.session-token', kind: 'Cookie', purpose: 'Keeps you signed in (prefixed __Secure- on https).', duration: 'up to 30 days' },
    { name: 'authjs.csrf-token', kind: 'Cookie', purpose: 'Protects sign-in against forged requests.', duration: 'browser session' },
    { name: 'authjs.callback-url', kind: 'Cookie', purpose: 'Returns you to the right page after sign-in.', duration: 'browser session' },
    { name: 'pbg:theme', kind: 'Local storage', purpose: 'Light, dark or device theme.', duration: 'until you clear it' },
    { name: 'pbg:text', kind: 'Local storage', purpose: '"Large text" mode.', duration: 'until you clear it' },
    { name: 'pbg:zones', kind: 'Local storage', purpose: 'A copy of the zones for faster loading and offline use.', duration: 'until you clear it' },
    { name: 'pbg:lastVehicleId, pbg:lastMinutes, pbg:lastMethod', kind: 'Local storage', purpose: 'Suggest your last vehicle, time and payment method.', duration: 'until you clear it' },
    { name: 'pbg:notified:…', kind: 'Local storage', purpose: 'Marks which expiry reminders were already shown.', duration: 'until you clear it' },
    { name: 'pbg:installDismissed', kind: 'Local storage', purpose: 'Remembers that you dismissed the install prompt.', duration: 'until you clear it' },
    { name: 'pbg:nowebgl', kind: 'Session storage', purpose: 'Only for a manual check with ?nowebgl=1: shows the map fallback (without WebGL) in this tab.', duration: 'until the tab is closed' },
    { name: 'pbg-static, pbg-api', kind: 'Service Worker cache', purpose: 'App files (scripts, icons, the offline page) and public data (zones, municipalities), so the app also works offline. Pages with personal data, private API responses and map tiles are not stored here.', duration: 'until you clear it; a limited number of files; data is deleted when you sign out' },
  ],
  licenseLabels: {
    direct: 'Direct dependencies',
    package: 'Package',
    version: 'Version',
    license: 'License',
    allTransitive: 'All other (transitive) dependencies',
    summary: 'Packages by license',
    total: '{n} packages in total',
  },
  contactSet: 'Contact for privacy and legal questions: [{email}](mailto:{email}).',
  contactUnset:
    'No contact email is set in this demonstration installation. If you need one, contact the person who gave you access to the app.',
};
