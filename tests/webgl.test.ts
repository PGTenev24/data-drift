import { describe, expect, it, vi } from 'vitest';
import { NO_WEBGL_KEY, supportsWebGL2, webglForcedOff } from '@/lib/webgl';

/** Документ с измислен canvas, който връща дадения резултат от getContext. */
function fakeDoc(getContext: (type: string) => unknown) {
  return { createElement: vi.fn(() => ({ getContext: vi.fn(getContext) })) };
}

describe('supportsWebGL2', () => {
  it('true, когато има WebGL2 контекст (и го освобождава веднага)', () => {
    const loseContext = vi.fn();
    const doc = fakeDoc((type) => (type === 'webgl2' ? { getExtension: () => ({ loseContext }) } : null));
    expect(supportsWebGL2(doc)).toBe(true);
    expect(doc.createElement).toHaveBeenCalledWith('canvas');
    expect(loseContext).toHaveBeenCalledOnce();
  });
  it('false, когато getContext("webgl2") връща null', () => {
    expect(supportsWebGL2(fakeDoc(() => null))).toBe(false);
  });
  it('false, когато getContext хвърля грешка', () => {
    expect(
      supportsWebGL2(
        fakeDoc(() => {
          throw new Error('blocked');
        }),
      ),
    ).toBe(false);
  });
  it('false, когато createElement хвърля грешка', () => {
    expect(
      supportsWebGL2({
        createElement: () => {
          throw new Error('no DOM');
        },
      }),
    ).toBe(false);
  });
  it('false без document (сървър / Node)', () => {
    expect(supportsWebGL2(undefined)).toBe(false);
  });
  it('true, дори ако освобождаването на контекста гръмне', () => {
    const doc = fakeDoc(() => ({
      getExtension: () => {
        throw new Error('x');
      },
    }));
    expect(supportsWebGL2(doc)).toBe(true);
  });
});

describe('webglForcedOff (?nowebgl=1)', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  it('?nowebgl=1 включва и се помни за раздела; ?nowebgl=0 го маха', () => {
    const s = memory();
    expect(webglForcedOff('', s)).toBe(false);
    expect(webglForcedOff('?nowebgl=1', s)).toBe(true);
    expect(s.getItem(NO_WEBGL_KEY)).toBe('1');
    expect(webglForcedOff('?zone=abc', s)).toBe(true);
    expect(webglForcedOff('?nowebgl=0', s)).toBe(false);
    expect(webglForcedOff('', s)).toBe(false);
  });
  it('без sessionStorage важи само адресът', () => {
    expect(webglForcedOff('?nowebgl=1', null)).toBe(true);
    expect(webglForcedOff('', null)).toBe(false);
  });
  it('грешка от sessionStorage не чупи нищо', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => undefined,
    };
    expect(webglForcedOff('?nowebgl=1', broken)).toBe(true);
    expect(webglForcedOff('', broken)).toBe(false);
  });
});

describe('mapUnavailableReason', () => {
  it('казва защо няма WebGL2 (със съобщението на браузъра)', async () => {
    const { mapUnavailableReason } = await import('@/lib/webgl');
    const doc = {
      createElement: () => {
        let listener: ((e: { statusMessage?: string }) => void) | undefined;
        return {
          addEventListener: (_t: string, l: (e: { statusMessage?: string }) => void) => (listener = l),
          getContext: () => {
            listener?.({ statusMessage: 'Could not create a WebGL context, hardware acceleration is disabled' });
            return null;
          },
        };
      },
    };
    expect(supportsWebGL2(doc)).toBe(false);
    const reason = mapUnavailableReason();
    expect(reason).toMatch(/WebGL2/);
    expect(reason).toMatch(/hardware acceleration is disabled/);
    expect(reason).toMatch(/хардуерното ускорение/);
  });
});
