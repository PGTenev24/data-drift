import { expect, test, type APIRequestContext } from '@playwright/test';
import { loginAs, api } from './helpers';

// Едновременни заявки срещу истинския сървър и база (e2e базата; DEMO_IGNORE_SCHEDULE=true → без край на
// платеното време). Правилото: една кола има най-много една активна сесия; повторен ключ връща същия
// резултат, не 500; едновременните удължавания не се губят.

const key = () => crypto.randomUUID();

async function burgasZone(request: APIRequestContext) {
  const { zones } = await (await api(request).get('/api/zones?municipality=burgas')).json();
  return zones.find((z: { color: string; supportsSms: boolean }) => z.color === 'blue' && z.supportsSms) as { id: string };
}

async function vehicle(request: APIRequestContext, plate: string) {
  const { vehicles } = await (await api(request).get('/api/vehicles')).json();
  return vehicles.find((v: { plate: string }) => v.plate === plate) as { id: string };
}

test('две едновременни паркирания на една кола: само едното минава', async ({ page }) => {
  await loginAs(page, 'Шофьор');
  const req = page.request;
  const zone = await burgasZone(req);
  const car = await vehicle(req, 'A1234KH');

  const body = () => ({ data: { vehicleId: car.id, zoneId: zone.id, minutes: 60, method: 'CARD', idempotencyKey: key() } });
  const results = await Promise.all([req.post('/api/sessions', body()), req.post('/api/sessions', body()), req.post('/api/sessions', body())]);
  const statuses = results.map((r) => r.status()).sort();
  expect(statuses.filter((s) => s < 300)).toHaveLength(1);
  expect(statuses.filter((s) => s >= 500)).toEqual([]);
  for (const r of results.filter((x) => x.status() >= 300)) {
    expect((await r.json()).error.code).toBe('ACTIVE_SESSION_EXISTS');
  }

  const ok = await results.find((r) => r.status() < 300)!.json();
  expect((await req.post(`/api/sessions/${ok.session.id}/cancel`)).ok()).toBe(true);
  // След прекратяване колата е свободна отново.
  const again = await req.post('/api/sessions', body());
  expect(again.status()).toBeLessThan(300);
  expect((await req.post(`/api/sessions/${(await again.json()).session.id}/cancel`)).ok()).toBe(true);
});

test('едновременни SMS удължавания: нищо не се губи, повторен ключ връща същото плащане', async ({ page }) => {
  await loginAs(page, 'Шофьор');
  const req = page.request;
  const zone = await burgasZone(req);
  const car = await vehicle(req, 'A1234KH');

  const created = await req.post('/api/sessions', {
    data: { vehicleId: car.id, zoneId: zone.id, minutes: 60, method: 'SMS', idempotencyKey: key() },
  });
  expect(created.status()).toBeLessThan(300);
  const { session } = await created.json();
  const startEnd = new Date(session.endAt).getTime();

  // Два различни ключа едновременно → и двете удължавания се записват (по 60 мин и по 1,00 €).
  const ext = (k: string) => req.post(`/api/sessions/${session.id}/extend`, { data: { minutes: 60, idempotencyKey: k } });
  const [a, b] = await Promise.all([ext(key()), ext(key())]);
  expect([a.status(), b.status()]).toEqual([200, 200]);

  // Един и същ ключ два пъти едновременно → един и същ отговор, без 500 и без второ плащане.
  const same = key();
  const [c, d] = await Promise.all([ext(same), ext(same)]);
  expect([c.status(), d.status()]).toEqual([200, 200]);
  expect((await c.json()).payment.id).toBe((await d.json()).payment.id);

  const final = (await (await req.get(`/api/sessions/${session.id}`)).json()).session;
  expect(new Date(final.endAt).getTime() - startEnd).toBe(3 * 60 * 60_000);
  expect(final.amountCents).toBe(session.amountCents * 4);
  expect(final.payments).toHaveLength(4);

  expect((await req.post(`/api/sessions/${session.id}/cancel`)).ok()).toBe(true);
});
