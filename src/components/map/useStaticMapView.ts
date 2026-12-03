'use client';

// Състоянието и жестовете на статичната карта (без WebGL2): център + приближение, влачене, колелце,
// щипване с два пръста и бутони. По време на жест се мести само CSS трансформацията на показаната
// картинка (директно през ref + requestAnimationFrame, без React състояние); след отпускане се
// иска нова картинка и тя замества старата едва когато се зареди (двоен буфер, без трептене).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { MapFocus } from '@/components/map/MapView';
import {
  clampZoom,
  exportMapUrl,
  MAX_ZOOM,
  MIN_ZOOM,
  PAN_STEP_FRACTION,
  positionFromTransform,
  staticView,
  type MapPosition,
  type StaticView,
  type ViewTransform,
} from '@/lib/static-map';

/** Под този праг (в px) докосването е клик/тап, не влачене. */
const DRAG_THRESHOLD = 5;
/** Колко време след колелцето/бутона чакаме, преди да поискаме нова картинка. */
const COMMIT_DELAY_MS = 250;

export interface ShownImage {
  view: StaticView;
  url: string;
  pos: MapPosition;
}

const IDENTITY: ViewTransform = { tx: 0, ty: 0, s: 1 };
const isIdentity = (t: ViewTransform) => Math.abs(t.tx) < 0.01 && Math.abs(t.ty) < 0.01 && Math.abs(t.s - 1) < 1e-6;

export function useStaticMapView(focus: MapFocus, boxRef: RefObject<HTMLDivElement | null>) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [pos, setPos] = useState<MapPosition>({ center: focus.center, zoom: clampZoom(focus.zoom) });
  const [focusKey, setFocusKey] = useState(focus.key);
  const [shown, setShown] = useState<ShownImage | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  // Нов ключ на фокуса (демо локация, „Моето място“, избор от списъка) → връщаме изгледа на фокуса.
  if (focusKey !== focus.key) {
    setFocusKey(focus.key);
    setPos({ center: focus.center, zoom: clampZoom(focus.zoom) });
  }

  const shownRef = useRef<ShownImage | null>(null);
  const transform = useRef<ViewTransform>({ ...IDENTITY });
  const frame = useRef(0);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  useLayoutEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  const paint = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = layerRef.current;
      if (!el) return;
      const t = transform.current;
      el.style.transform = isIdentity(t) ? '' : `translate(${t.tx}px, ${t.ty}px) scale(${t.s})`;
    });
  }, []);

  const resetTransform = useCallback(() => {
    transform.current = { ...IDENTITY };
    const el = layerRef.current;
    if (el) el.style.transform = '';
  }, []);

  // Размерът следва контейнера (височината е фиксирана в CSS).
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setSize({ w: Math.round(el.clientWidth), h: Math.round(el.clientHeight) });
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, [boxRef]);

  const view = useMemo(
    () => (size && size.w > 0 && size.h > 0 ? staticView(pos.center, pos.zoom, size.w, size.h) : null),
    [size, pos],
  );
  const url = useMemo(
    () => (view ? exportMapUrl(view, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1) : null),
    [view],
  );

  const cancelPending = useCallback(() => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = null;
  }, []);

  // Смяна на фокуса: отмяна на недовършени жестове и трансформации.
  useLayoutEffect(() => {
    cancelPending();
    pointers.current.clear();
    resetTransform();
  }, [focusKey, cancelPending, resetTransform]);

  /** Прилага натрупаната трансформация: нов център/приближение → нова картинка. */
  const commit = useCallback(() => {
    cancelPending();
    const sh = shownRef.current;
    if (!sh || isIdentity(transform.current)) return;
    setPos(positionFromTransform(sh.pos.center, sh.pos.zoom, sh.view.width, sh.view.height, transform.current));
  }, [cancelPending]);

  const scheduleCommit = useCallback(() => {
    cancelPending();
    commitTimer.current = setTimeout(commit, COMMIT_DELAY_MS);
  }, [cancelPending, commit]);

  // Двоен буфер: новата картинка се зарежда на заден план и замества старата, когато е готова.
  useEffect(() => {
    if (!url || !view) return;
    if (shownRef.current?.url === url) {
      if (!commitTimer.current && pointers.current.size === 0) resetTransform();
      return;
    }
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const img = new Image();
    const apply = () => {
      if (cancelled) return;
      // Не подменяме картинката под ръката на потребителя — чакаме жеста да приключи.
      if (commitTimer.current || pointers.current.size > 0) {
        retry = setTimeout(apply, 120);
        return;
      }
      setShown({ view, url, pos });
    };
    img.onload = apply;
    img.onerror = () => {
      if (!cancelled) setFailedUrl(url);
    };
    img.src = url;
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      img.onload = null;
      img.onerror = null;
    };
  }, [url, view, pos, resetTransform]);

  // Новата картинка е вече за новия изглед → трансформацията се нулира.
  useLayoutEffect(() => {
    resetTransform();
  }, [shown, resetTransform]);

  /** Мащабира около точка (в px спрямо кутията), със зачитане на границите на приближението. */
  const scaleAt = useCallback(
    (factor: number, ax: number, ay: number) => {
      const sh = shownRef.current;
      if (!sh) return;
      const t = transform.current;
      const s = Math.min(2 ** (MAX_ZOOM - sh.pos.zoom), Math.max(2 ** (MIN_ZOOM - sh.pos.zoom), t.s * factor));
      const k = s / t.s;
      transform.current = { tx: ax - (ax - t.tx) * k, ty: ay - (ay - t.ty) * k, s };
      paint();
    },
    [paint],
  );

  const zoomBy = useCallback(
    (levels: number) => {
      const box = boxRef.current;
      if (!box) return;
      scaleAt(2 ** levels, box.clientWidth / 2, box.clientHeight / 2);
      scheduleCommit();
    },
    [boxRef, scaleAt, scheduleCommit],
  );

  /** dirX/dirY: накъде гледаме (-1/0/1); картинката се мести обратно. */
  const panBy = useCallback(
    (dirX: number, dirY: number) => {
      const box = boxRef.current;
      if (!box || !shownRef.current) return;
      const t = transform.current;
      transform.current = {
        ...t,
        tx: t.tx - dirX * box.clientWidth * PAN_STEP_FRACTION,
        ty: t.ty - dirY * box.clientHeight * PAN_STEP_FRACTION,
      };
      paint();
      scheduleCommit();
    },
    [boxRef, paint, scheduleCommit],
  );

  // Мишка, докосване (Pointer Events), колелце, клавиши.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const rel = (e: { clientX: number; clientY: number }) => {
      const r = box.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onControl = (e: Event) => (e.target as Element | null)?.closest?.('[data-map-control]') != null;

    // Базата на текущия жест: трансформацията и точките в момента, в който наборът от пръсти се е сменил.
    let base: ViewTransform = { ...IDENTITY };
    let start: { x: number; y: number }[] = [];
    let moved = false;
    const rebase = () => {
      base = { ...transform.current };
      start = [...pointers.current.values()];
    };

    const onDown = (e: PointerEvent) => {
      if (onControl(e) || (e.pointerType === 'mouse' && e.button !== 0) || !shownRef.current) return;
      if (pointers.current.size >= 2) return;
      cancelPending();
      pointers.current.set(e.pointerId, rel(e));
      if (pointers.current.size === 1) moved = false;
      rebase();
    };
    const onMove = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.set(e.pointerId, rel(e));
      const pts = [...pointers.current.values()];
      if (!moved) {
        const far = pts.some((p, i) => Math.hypot(p.x - start[i].x, p.y - start[i].y) > DRAG_THRESHOLD);
        if (!far && pts.length === 1) return;
        moved = true;
        // Захващаме показалеца едва при истинско влачене, за да остане кликът върху зона.
        for (const id of pointers.current.keys()) {
          try {
            box.setPointerCapture(id);
          } catch {
            /* показалецът може вече да е отпуснат */
          }
        }
      }
      const sh = shownRef.current;
      if (!sh) return;
      if (pts.length === 1) {
        transform.current = { ...base, tx: base.tx + pts[0].x - start[0].x, ty: base.ty + pts[0].y - start[0].y };
      } else {
        const d0 = Math.hypot(start[0].x - start[1].x, start[0].y - start[1].y) || 1;
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const s = Math.min(2 ** (MAX_ZOOM - sh.pos.zoom), Math.max(2 ** (MIN_ZOOM - sh.pos.zoom), (base.s * d) / d0));
        const m0 = { x: (start[0].x + start[1].x) / 2, y: (start[0].y + start[1].y) / 2 };
        const m = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        // Точката под началната средина остава под текущата.
        const qx = (m0.x - base.tx) / base.s;
        const qy = (m0.y - base.ty) / base.s;
        transform.current = { tx: m.x - qx * s, ty: m.y - qy * s, s };
      }
      paint();
    };
    const onUp = (e: PointerEvent) => {
      if (!pointers.current.delete(e.pointerId)) return;
      try {
        box.releasePointerCapture(e.pointerId);
      } catch {
        /* не е бил захванат */
      }
      if (pointers.current.size === 0) {
        // Жест или недовършено колелце/бутон, чийто таймер сме спрели при докосването → прилагаме го.
        if (moved || !isIdentity(transform.current)) commit();
        moved = false;
      } else {
        rebase(); // остава един пръст → продължава като влачене
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (onControl(e) || !shownRef.current) return;
      e.preventDefault();
      const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dy = Math.max(-300, Math.min(300, e.deltaY * px));
      const a = rel(e);
      scaleAt(2 ** (-dy / 300), a.x, a.y);
      scheduleCommit();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target !== box || e.ctrlKey || e.metaKey || e.altKey) return;
      const dirs: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      if (dirs[e.key]) panBy(...dirs[e.key]);
      else if (e.key === '+' || e.key === '=') zoomBy(1);
      else if (e.key === '-' || e.key === '_') zoomBy(-1);
      else return;
      e.preventDefault();
    };

    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', onUp);
    box.addEventListener('pointercancel', onUp);
    box.addEventListener('wheel', onWheel, { passive: false });
    box.addEventListener('keydown', onKey);
    return () => {
      box.removeEventListener('pointerdown', onDown);
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerup', onUp);
      box.removeEventListener('pointercancel', onUp);
      box.removeEventListener('wheel', onWheel);
      box.removeEventListener('keydown', onKey);
    };
  }, [boxRef, cancelPending, commit, paint, panBy, scaleAt, scheduleCommit, zoomBy]);

  useEffect(
    () => () => {
      cancelPending();
      cancelAnimationFrame(frame.current);
    },
    [cancelPending],
  );

  const loading = url !== null && shown?.url !== url && failedUrl !== url;
  const failed = url !== null && failedUrl === url;
  return { layerRef, shown, loading, failed, zoomBy, panBy };
}
