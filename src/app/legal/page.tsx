import type { Metadata } from 'next';
import { Page } from '@/components/layout/Page';
import { Card } from '@/components/ui/Card';
import { legalContent } from '@/content/legal';
import { getLocale } from '@/i18n/server';
import { env } from '@/server/env';
import { Licenses } from './Licenses';
import { RichText } from './RichText';

export async function generateMetadata(): Promise<Metadata> {
  return { title: legalContent(await getLocale()).title };
}

export default async function LegalPage() {
  const c = legalContent(await getLocale());
  const email = env.contactEmail;

  return (
    <Page title={c.title} subtitle={c.updated}>
      <p className="mb-6 text-lg">{c.intro}</p>

      <nav aria-label={c.tocLabel} className="mb-8">
        <Card>
          <p className="mb-2 font-semibold">{c.tocLabel}</p>
          <ul className="flex flex-col">
            {c.sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex min-h-12 items-center text-lg text-primary underline underline-offset-4">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </nav>

      {c.sections.map((s) => (
        <section key={s.id} id={s.id} className="mb-10 scroll-mt-20">
          <h2 className="mb-3 text-2xl font-bold">{s.title}</h2>
          <div className="flex flex-col gap-3 text-lg leading-relaxed">
            {s.blocks.map((b, i) => {
              switch (b.type) {
                case 'p':
                  return (
                    <p key={i}>
                      <RichText text={b.text} />
                    </p>
                  );
                case 'h3':
                  return (
                    <h3 key={i} className="mt-3 text-xl font-semibold">
                      {b.text}
                    </h3>
                  );
                case 'ul':
                  return (
                    <ul key={i} className="ml-6 flex list-disc flex-col gap-2">
                      {b.items.map((it, j) => (
                        <li key={j}>
                          <RichText text={it} />
                        </li>
                      ))}
                    </ul>
                  );
                case 'contact':
                  return (
                    <p key={i} className="rounded-2xl bg-surface-2 p-4">
                      <RichText text={email ? c.contactSet.replaceAll('{email}', email) : c.contactUnset} />
                    </p>
                  );
                case 'licenses':
                  return <Licenses key={i} labels={c.licenseLabels} />;
                case 'storage':
                  return (
                    <div key={i} className="overflow-x-auto rounded-2xl border border-border">
                      <table className="w-full min-w-[36rem] border-collapse text-left">
                        <thead className="bg-surface-2">
                          <tr>
                            <th scope="col" className="p-3">{c.storageHead.name}</th>
                            <th scope="col" className="p-3">{c.storageHead.kind}</th>
                            <th scope="col" className="p-3">{c.storageHead.purpose}</th>
                            <th scope="col" className="p-3">{c.storageHead.duration}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.storage.map((r) => (
                            <tr key={r.name} className="border-t border-border align-top">
                              <th scope="row" className="p-3 font-mono text-base font-semibold break-all">{r.name}</th>
                              <td className="p-3">{r.kind}</td>
                              <td className="p-3">{r.purpose}</td>
                              <td className="p-3">{r.duration}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
              }
            })}
          </div>
        </section>
      ))}
    </Page>
  );
}
