'use client';

import { ExportButton } from './ExportButton';

// Every server export gets the same two buttons in the same order: Excel first
// (it is what the office actually opens — Arabic, phone numbers with their
// leading zero, no delimiter to fiddle with), CSV second for anything else.
// The server takes `format=xlsx` and `format=csv`; `sep=;` is what Egyptian
// Excel expects from a CSV, so the CSV button always asks for it.
export function ExportPair({
  basePath,
  params = '',
  nameBase,
  csvLabel = 'CSV',
  xlsxLabel = 'Excel',
}: {
  basePath: string;
  params?: string;
  nameBase: string;
  csvLabel?: string;
  xlsxLabel?: string;
}) {
  const extra = params ? (params.startsWith('?') ? params.slice(1) : params) : '';
  const join = (q: string) => `${basePath}?${q}${extra ? `&${extra}` : ''}`;

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <ExportButton
        path={join('format=xlsx')}
        fileName={`${nameBase}.xlsx`}
        label={xlsxLabel}
        className="btn-gold"
      />
      <ExportButton
        path={join('format=csv&sep=;')}
        fileName={`${nameBase}.csv`}
        label={csvLabel}
      />
    </span>
  );
}
