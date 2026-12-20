'use client';

import { Menu, Pill, styles as s } from '@/features/ui/kit';
import { dateTime } from '@/features/ui/format';

export type ChannelRow = {
  channel: string;
  configured: boolean;
  endpointHost?: string | null;
  updatedAt?: string | null;
  updatedByName?: string | null;
};

const META: Record<string, { name: string; blurb: string; icon: string }> = {
  EMAIL: { name: 'البريد الإلكتروني', blurb: 'تنبيهات على بريد الموكل والزملاء.', icon: '✉' },
  SMS: { name: 'رسائل SMS', blurb: 'رسالة قصيرة على موبايل الموكل.', icon: '✆' },
  WHATSAPP: { name: 'واتساب', blurb: 'رسالة واتساب على رقم الموكل.', icon: '✆' },
};

export function ChannelCard({ row, onSetup, onRevoke }: { row: ChannelRow; onSetup: () => void; onRevoke: () => void }) {
  const meta = META[row.channel] ?? { name: row.channel, blurb: '', icon: '◍' };
  return (
    <div className={s.rowCard} style={{ alignItems: 'flex-start' }}>
      <span className={s.avatar} aria-hidden="true" style={{ fontSize: 17 }}>
        {meta.icon}
      </span>
      <div className={s.rowMain}>
        <div className={s.row} style={{ gap: 8 }}>
          <span className={s.rowName}>{meta.name}</span>
          <Pill tone={row.configured ? 'ok' : 'muted'} dot>
            {row.configured ? 'مضبوطة وجاهزة' : 'مش مضبوطة'}
          </Pill>
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{meta.blurb}</span>
        <div className={s.rowMeta}>
          {row.configured ? (
            <>
              {row.endpointHost ? (
                <span dir="ltr" className={s.mono}>
                  {row.endpointHost}
                </span>
              ) : null}
              {row.updatedAt ? <span>آخر تحديث {dateTime(row.updatedAt)}</span> : null}
              {row.updatedByName ? <span>— {row.updatedByName}</span> : null}
            </>
          ) : (
            <span>لسه محدش ضبطها. التنبيهات مش هتخرج من القناة دي.</span>
          )}
        </div>
      </div>
      <div className={s.rowActions}>
        <button type="button" className={row.configured ? s.btnGhost : s.btnGold} onClick={onSetup}>
          {row.configured ? 'تعديل الإعداد' : 'إعداد القناة'}
        </button>
        <Menu
          label={`خيارات ${meta.name}`}
          actions={[
            { key: 'setup', label: row.configured ? 'تعديل الإعداد' : 'إعداد القناة', onSelect: onSetup },
            { key: 'revoke', label: 'إلغاء الإعداد', danger: true, disabled: !row.configured, onSelect: onRevoke },
          ]}
        />
      </div>
    </div>
  );
}
