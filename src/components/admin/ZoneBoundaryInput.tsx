'use client';

// Граница на зона без карта (устройство без WebGL2): GeoJSON Polygon като текст, с валидация
// (затворен пръстен, поне 3 точки, без самопресичане) — същата като при чертане и на сървъра.

import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import type { MessageKey } from '@/i18n';
import { formatPolygonInput, parsePolygonInput, type PolygonInputError } from '@/lib/polygon-input';
import type { GeoJsonPolygon, ZoneGeometry } from '@/types/geo';

const ERROR_KEYS: Record<PolygonInputError, MessageKey> = {
  badJson: 'admin.form.geojsonBadJson',
  notPolygon: 'admin.form.geojsonNotPolygon',
  notClosed: 'admin.form.geojsonNotClosed',
  tooFewPoints: 'admin.form.geojsonTooFewPoints',
  selfIntersecting: 'admin.form.geojsonSelfIntersecting',
  zeroArea: 'admin.form.geojsonZeroArea',
};

export function ZoneBoundaryInput({
  polygon,
  onChange,
}: {
  polygon: ZoneGeometry | null;
  onChange: (polygon: GeoJsonPolygon) => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const [text, setText] = useState(() => (polygon?.type === 'Polygon' ? formatPolygonInput(polygon) : ''));
  const [error, setError] = useState<PolygonInputError | null>(null);
  const [applied, setApplied] = useState<number | null>(null);

  function apply() {
    const res = parsePolygonInput(text);
    if (!res.ok) {
      setError(res.error);
      setApplied(null);
      return;
    }
    setError(null);
    setApplied(res.polygon.coordinates[0].length - 1);
    onChange(res.polygon);
  }

  return (
    <div className="flex flex-col gap-3">
      <Alert tone="warning">{t('admin.form.noMap')}</Alert>
      <label htmlFor={id} className="text-lg font-semibold">
        {t('admin.form.geojsonLabel')}
      </label>
      <p id={`${id}-hint`} className="text-lg text-muted">
        {t('admin.form.geojsonHint')}
      </p>
      <textarea
        id={id}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setApplied(null);
        }}
        rows={12}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
        aria-invalid={error ? true : undefined}
        className="min-h-48 w-full rounded-xl border-2 border-border bg-surface p-3 font-mono text-base"
        placeholder={'{ "type": "Polygon", "coordinates": [[[27.47, 42.49], [27.48, 42.49], [27.48, 42.5], [27.47, 42.49]]] }'}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-lg font-semibold text-danger">
          {t(ERROR_KEYS[error])}
        </p>
      ) : null}
      {applied !== null ? (
        <p role="status" className="text-lg text-success">
          {t('admin.form.geojsonApplied', { n: applied })}
        </p>
      ) : null}
      <div>
        <Button type="button" variant="secondary" icon="check" onClick={apply}>
          {t('admin.form.geojsonApply')}
        </Button>
      </div>
    </div>
  );
}
