import 'server-only';
import { cache } from 'react';
import { getSessionUser } from '@/server/auth-guards';
import { prisma } from '@/server/db';

export interface AdminContext {
  municipality: {
    id: string;
    name: string;
    nameEn: string;
    center: { lat: number; lng: number };
    zoom: number;
  };
}

/** Общината на влезлия админ или null, ако потребителят не е админ на община. */
export const getAdminContext = cache(async (): Promise<AdminContext | null> => {
  const user = await getSessionUser();
  if (!user || user.role !== 'admin' || !user.municipalityId) return null;
  const m = await prisma.municipality.findUnique({ where: { id: user.municipalityId } });
  if (!m) return null;
  return {
    municipality: {
      id: m.id,
      name: m.name,
      nameEn: m.nameEn,
      center: { lat: m.centerLat, lng: m.centerLng },
      zoom: m.zoom,
    },
  };
});
