import type { MunicipalitiesResponse } from '@/types/api';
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
    municipalities: rows.map((m) => toMunicipalityDTO(m, m._count.zones)),
  });
});
