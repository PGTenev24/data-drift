// Къде на екрана са надписите на зоните — за проверка на клика по картата (data-zone-points на контейнера).
// Чист модул: приема всичко с метод project(), без да импортира картата.

import { labelPoint } from '@/lib/geo';
import type { ZoneDTO } from '@/types/domain';

export interface Projector {
  project(lngLat: [number, number]): { x: number; y: number };
  getContainer(): { clientWidth: number; clientHeight: number };
}

/** { id: [x, y] } в пиксели на картата — само зоните, чийто надпис е в кадъра. */
export function projectZonePoints(map: Projector, zones: readonly Pick<ZoneDTO, 'id' | 'polygon'>[]): Record<string, [number, number]> {
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  const out: Record<string, [number, number]> = {};
  for (const z of zones) {
    const at = labelPoint(z.polygon);
    const p = map.project([at.lng, at.lat]);
    if (p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h) out[z.id] = [Math.round(p.x), Math.round(p.y)];
  }
  return out;
}
