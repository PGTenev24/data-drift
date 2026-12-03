import type { MunicipalitiesResponse } from '@/types/api';
import { HOME_CITY } from '@/lib/constants';
import { prisma } from '@/server/db';
import { toMunicipalityDTO } from '@/server/dto';
import { handle, json } from '@/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const rows = await prisma.municipality.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { zones: { where: { isActive: true } } } } },
  });
  return json<MunicipalitiesResponse>({
    // Бургас (основният град) е първи, останалите — по азбучен ред.
    municipalities: rows
      .map((m) => toMunicipalityDTO(m, m._count.zones))
      .sort((a, b) => Number(b.slug === HOME_CITY.slug) - Number(a.slug === HOME_CITY.slug) || a.name.localeCompare(b.name, 'bg')),
  });
});
