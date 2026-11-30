/** Безопасно четене/запис в localStorage (частен режим, пълно хранилище). */
export function getPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setPref(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // няма място / забранено — не е критично
  }
}
