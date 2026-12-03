// Може ли това устройство да покаже интерактивната карта (MapLibre GL JS иска WebGL2)?
// Проверява се ПРЕДИ да се зареди библиотеката: без WebGL2 тя изобщо не се тегли и вместо картата има запасен вариант
// (съобщение + списък със зони, без картинка).

/** Ключ в sessionStorage: ?nowebgl=1 включва запасния вариант за този раздел (ръчна проверка), ?nowebgl=0 го маха. */
export const NO_WEBGL_KEY = 'pbg:nowebgl';

type CanvasLike = {
  getContext(type: string): unknown;
  addEventListener?(type: string, listener: (e: { statusMessage?: string }) => void): void;
};
type CanvasFactory = { createElement(tag: 'canvas'): CanvasLike };

/** Защо последната проверка за WebGL2 е дала false (за конзолата); null — проверката е минала или не е правена. */
let lastFailure: string | null = null;

/**
 * true, ако браузърът дава WebGL2 контекст. Ползва временен canvas, който не се добавя в страницата.
 * Хваща всички грешки (блокиран WebGL, политики на браузъра, липсващ document) → false.
 */
export function supportsWebGL2(doc: CanvasFactory | undefined = typeof document === 'undefined' ? undefined : document): boolean {
  try {
    lastFailure = null;
    if (!doc) {
      lastFailure = 'няма document (не е в браузъра)';
      return false;
    }
    const canvas = doc.createElement('canvas');
    // Браузърът казва защо не дава контекст (напр. изключено хардуерно ускорение, блокиран GPU) в това събитие.
    let status = '';
    canvas.addEventListener?.('webglcontextcreationerror', (e) => {
      status = e.statusMessage ?? '';
    });
    const gl = canvas.getContext('webgl2') as { getExtension?: (name: string) => { loseContext?: () => void } | null } | null;
    if (!gl) {
      let webgl1 = false;
      try {
        webgl1 = !!doc.createElement('canvas').getContext('webgl');
      } catch {
        webgl1 = false;
      }
      lastFailure =
        `браузърът не дава WebGL2 контекст (WebGL1: ${webgl1 ? 'има' : 'също няма'})` +
        (status ? `: ${status}` : '') +
        (webgl1 ? '' : ' — най-често е изключено хардуерното ускорение на браузъра (виж chrome://gpu)');
      return false;
    }
    // Временният контекст се освобождава веднага — браузърите позволяват ограничен брой WebGL контексти.
    try {
      gl.getExtension?.('WEBGL_lose_context')?.loseContext?.();
    } catch {
      /* без значение */
    }
    return true;
  } catch (e) {
    lastFailure = `проверката за WebGL2 хвърли грешка: ${e instanceof Error ? e.message : String(e)}`;
    return false;
  }
}

/** Дали картата е изключена ръчно с ?nowebgl=1 (запомня се за раздела, докато не дойде ?nowebgl=0). */
export function webglForcedOff(search: string, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null): boolean {
  let flag: string | null = null;
  try {
    flag = new URLSearchParams(search).get('nowebgl');
  } catch {
    flag = null;
  }
  try {
    if (flag === '1') storage?.setItem(NO_WEBGL_KEY, '1');
    else if (flag === '0') storage?.removeItem(NO_WEBGL_KEY);
    return flag === '1' || (flag !== '0' && storage?.getItem(NO_WEBGL_KEY) === '1');
  } catch {
    // sessionStorage може да е недостъпен (частен режим, забранен) — тогава важи само адресът.
    return flag === '1';
  }
}

let cached: boolean | null = null;

/** Само в браузъра: може ли да се покаже интерактивната карта. Резултатът от WebGL проверката се пази. */
export function canShowInteractiveMap(): boolean {
  if (typeof window === 'undefined') return false;
  let storage: Storage | null = null;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = null;
  }
  if (webglForcedOff(window.location.search, storage)) return false;
  if (cached === null) cached = supportsWebGL2();
  return cached;
}

/** Защо интерактивната карта не се показва (за конзолата). Извиква се след canShowInteractiveMap() === false. */
export function mapUnavailableReason(): string {
  if (typeof window === 'undefined') return lastFailure ?? 'на сървъра (картата се проверява само в браузъра)';
  let storage: Storage | null = null;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = null;
  }
  if (webglForcedOff(window.location.search, storage)) return 'изключена ръчно с ?nowebgl=1 (за този раздел; ?nowebgl=0 я връща)';
  return lastFailure ?? 'неизвестна причина';
}
