import type { LegalContent } from '@/content/legal';
import licenses from '@/content/licenses.json';

interface Pkg {
  name: string;
  version: string;
  license: string;
  homepage: string | null;
  direct: boolean;
}

const list = licenses as Pkg[];

function PkgTable({ pkgs, labels }: { pkgs: Pkg[]; labels: LegalContent['licenseLabels'] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[32rem] border-collapse text-left text-lg">
        <thead className="bg-surface-2">
          <tr>
            <th scope="col" className="p-3">{labels.package}</th>
            <th scope="col" className="p-3">{labels.version}</th>
            <th scope="col" className="p-3">{labels.license}</th>
          </tr>
        </thead>
        <tbody>
          {pkgs.map((p) => (
            <tr key={`${p.name}@${p.version}`} className="border-t border-border">
              <td className="px-3 py-0.5 break-all">
                {p.homepage ? (
                  <a href={p.homepage} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center text-primary underline underline-offset-4">
                    {p.name}
                  </a>
                ) : (
                  p.name
                )}
              </td>
              <td className="p-3">{p.version}</td>
              <td className="p-3">{p.license}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Генерираният списък с лицензи (src/content/licenses.json, виж scripts/licenses.mjs). */
export function Licenses({ labels }: { labels: LegalContent['licenseLabels'] }) {
  const direct = list.filter((p) => p.direct);
  const others = list.filter((p) => !p.direct);
  const counts = new Map<string, number>();
  for (const p of list) counts.set(p.license, (counts.get(p.license) ?? 0) + 1);
  const summary = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-xl font-semibold">{labels.direct} ({direct.length})</h3>
      <PkgTable pkgs={direct} labels={labels} />
      <details className="rounded-2xl border border-border p-4">
        <summary className="min-h-12 cursor-pointer text-lg font-semibold">
          {labels.allTransitive} ({others.length})
        </summary>
        <div className="mt-3 flex flex-col gap-4">
          <p className="font-semibold">
            {labels.total.replace('{n}', String(list.length))} · {labels.summary}:
          </p>
          <ul className="flex flex-wrap gap-2">
            {summary.map(([license, n]) => (
              <li key={license} className="rounded-full bg-surface-2 px-3 py-1 text-lg">
                {license}: {n}
              </li>
            ))}
          </ul>
          <PkgTable pkgs={others} labels={labels} />
        </div>
      </details>
    </div>
  );
}
