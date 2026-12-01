/** Съдържанието на /legal: по език, като данни. Връзките са във вид [текст](адрес), **удебелено**. */

export type LegalBlock =
  | { type: 'p'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'storage' }
  | { type: 'licenses' }
  | { type: 'contact' };

export interface LegalSection {
  id: 'copyright' | 'licenses' | 'privacy' | 'storage' | 'terms';
  title: string;
  blocks: LegalBlock[];
}

export interface StorageRow {
  name: string;
  kind: string;
  purpose: string;
  duration: string;
}

export interface LegalContent {
  title: string;
  intro: string;
  updated: string;
  tocLabel: string;
  sections: LegalSection[];
  storageHead: { name: string; kind: string; purpose: string; duration: string };
  storage: StorageRow[];
  licenseLabels: {
    direct: string;
    package: string;
    version: string;
    license: string;
    allTransitive: string;
    summary: string;
    total: string;
  };
  /** Връзка за имейл при зададен CONTACT_EMAIL; {email} се заменя. */
  contactSet: string;
  contactUnset: string;
}
