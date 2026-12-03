# Полигони на платените зони в Бургас

Генератор на приблизителни полигони за 14-те подзони (9 сини, 5 зелени) по официалното описание на
Общинско предприятие „Транспорт“ (състояние към 07.05.2024).

- `node scripts/burgas-zones/build.mjs --fetch` — сваля OSM данните (Overpass, малки заявки) в `osm-cache.json`
- `node scripts/burgas-zones/build.mjs` — строи `prisma/data/burgas-zones.json` от кеша (детерминирано)
- `--svg out.svg [--view x0,y0,x1,y1 мащаб]` — SVG преглед (метри от 42.5°N, 27.46°E)

Използва `polyclip-ts` (devDependency) за обединение/изрязване.

Данни: © OpenStreetMap contributors, ODbL — https://www.openstreetmap.org/copyright
