// Стара Загора: „Зелена зона“ (единствената платена зона в града).
// Граници: Заповед № 10-00-1416/02.07.2014 — север ул. „Августа Траяна“, юг бул. „Славянски“, запад ул. „Д-р Тодор
// Стоянович“, изток бул. „Свети Патриарх Евтимий“: https://www.starazagora.bg/uploads/posts/Zap_10-00-1416_2014.pdf;
// улиците — от OpenStreetMap (© сътрудниците на OpenStreetMap, ODbL), по описанието на общината. Платени са само изброените в заповедта улици вътре в тази граница.
// Цени, часове, престой и SMS: https://www.starazagora.bg/bg/rezhim-na-kratkovremenno-plateno-parkirane-zelena-zona/
// ГЕНЕРИРАН ФАЙЛ (.docs-build/gen-cities.cjs) — не се редактира на ръка.
import type { Position } from '../../src/types/geo';
import { weekSchedule, type SeedZone } from './common';

/** Тарифата на зона от един вид (цена в евроцентове, стъпка, максимален престой, SMS номер, график). */
type Tariff = Pick<SeedZone, 'color' | 'priceCentsPerHour' | 'stepMinutes' | 'maxMinutes' | 'sms' | 'direct' | 'schedule'>;

/** Зелена зона: 1,00 €/ч, пон–пет 08:00–18:00, съб 09:00–14:00, до 3 ч, SMS 1342. */
const GREEN: Tariff = { color: 'green', priceCentsPerHour: 100, stepMinutes: 30, maxMinutes: 180, sms: '1342', direct: true, schedule: weekSchedule({ weekdays: ['08:00', '18:00'], sat: ['09:00', '14:00'] }) };

/** Една зона в Стара Загора с дадената тарифа. */
const zone = (name: string, nameEn: string, tariff: Tariff, ring: Position[]): SeedZone => ({ municipality: 'stara-zagora', name, nameEn, ...tariff, ring });

/** Всички зони в Стара Загора (1). */
export const STARA_ZAGORA_ZONES: SeedZone[] = [
  zone("Зелена зона", "Green zone", GREEN, [[25.616876,42.431034], [25.617685,42.430706], [25.632294,42.433145], [25.636007,42.421231], [25.63608,42.420792], [25.636018,42.420659], [25.621873,42.418269], [25.621394,42.418228], [25.620843,42.418304], [25.615285,42.422394], [25.614488,42.423345], [25.613342,42.427187], [25.612859,42.428282], [25.616876,42.431034]]),
];
