// Русе: зони за кратковременно платено паркиране. Пълен актуален списък на улиците не е публикуван; тук са само
// отсечките от https://obshtinaruse.bg/novi-parkomati-i-vazmozhnosti-za-plashtane-v-zonite-za-parkirane-v-ruse (19.08.2025),
// като ивици по 12 m от двете страни на оста на улицата; улиците — от OpenStreetMap (© сътрудниците на OpenStreetMap, ODbL), по описанието на общината.
// Цена: https://obshtinaruse.bg/obshtinskiyat-savet-v-ruse-odobri-novi-tseni-za-parkirane-ot-1-fevruari-2026-g (0,80 €/ч);
// часове: https://obshtinaruse.bg/prieha-oblekchenia-v-reda-za-parkirane-v-ruse (пон–пет 08:00–17:30); престой до 3 ч;
// SMS 1382: https://obshtinaruse.bg/zonite-za-kratkovremenno-parkirane-v-ruse-sa-s-nova-tsena (2020 г.).
// ГЕНЕРИРАН ФАЙЛ (.docs-build/gen-cities.cjs) — не се редактира на ръка.
import type { Position } from '../../src/types/geo';
import { weekSchedule, type SeedZone } from './common';

/** Тарифата на зона от един вид (цена в евроцентове, стъпка, максимален престой, SMS номер, график). */
type Tariff = Pick<SeedZone, 'color' | 'priceCentsPerHour' | 'stepMinutes' | 'maxMinutes' | 'sms' | 'direct' | 'schedule'>;

/** Платена зона: 0,80 €/ч, пон–пет 08:00–17:30, до 3 ч, SMS 1382. */
const PAID: Tariff = { color: 'blue', priceCentsPerHour: 80, stepMinutes: 30, maxMinutes: 180, sms: '1382', direct: true, schedule: weekSchedule({ weekdays: ['08:00', '17:30'] }) };

/** Една зона в Русе с дадената тарифа. */
const zone = (name: string, nameEn: string, tariff: Tariff, ring: Position[]): SeedZone => ({ municipality: 'ruse', name, nameEn, ...tariff, ring });

/** Всички зони в Русе (2). */
export const RUSE_ZONES: SeedZone[] = [
  zone("Платена зона – ул. Отец Паисий", "Paid zone – Otets Paisiy St", PAID, [[25.947435,43.847052], [25.947951,43.846388], [25.94855,43.845801], [25.948317,43.845666], [25.947357,43.846657], [25.947163,43.846962], [25.947435,43.847052]]),
  zone("Платена зона – ул. Тома Кърджиев", "Paid zone – Toma Kardzhiev St", PAID, [[25.946606,43.846113], [25.948464,43.845839], [25.948404,43.845627], [25.946546,43.845902], [25.946606,43.846113]]),
];
