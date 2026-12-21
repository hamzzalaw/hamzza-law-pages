'use client';

// مقارنة نص القاعدة وقت الاعتماد: لما القاعدة تتغيّر بعد ما المكتب اعتمدها، التنبيه لوحده
// («النص اتغيّر») مش كفاية — المحامي محتاج يشوف **إيه** اللي اتغيّر. فبنعرض النصين جنب بعض،
// والكلمات اللي اتشالت واللي اتضافت متعلّمة، وتاريخ الاعتماد ومين اعتمد من الصف نفسه.

import { useMemo } from 'react';

export type RuleApproval = {
  approvedAtCalculation: boolean;
  approvedNow: boolean;
  approvedAt: string | null;
  approvedBy: string | null;
  sourceText: string | null;
  approvedSourceText: string | null;
  stale: boolean;
  staleReason: string | null;
  needsRederivation: boolean;
};

type Piece = { text: string; kind: 'same' | 'added' | 'removed' };

// فرق على مستوى الكلمة: بنقصّ المشترك من الأول والآخر، وبعدين نعلّم اللي في النص
// واحد ومش في التاني. ده مش فرق مثالي، بس بيوصّل الفكرة بدقة كافية لنص مادة قانونية
// ومبيحتاجش مكتبة زيادة على الوزن.
function diffWords(before: string, after: string): { left: Piece[]; right: Piece[] } {
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }
  const left: Piece[] = [];
  const right: Piece[] = [];
  if (start) {
    left.push({ text: a.slice(0, start).join(''), kind: 'same' });
    right.push({ text: b.slice(0, start).join(''), kind: 'same' });
  }
  const removed = a.slice(start, endA + 1).join('');
  const added = b.slice(start, endB + 1).join('');
  if (removed) left.push({ text: removed, kind: 'removed' });
  if (added) right.push({ text: added, kind: 'added' });
  if (endA + 1 < a.length) {
    left.push({ text: a.slice(endA + 1).join(''), kind: 'same' });
    right.push({ text: b.slice(endB + 1).join(''), kind: 'same' });
  }
  return { left, right };
}

function when(v: string | null): string {
  if (!v) return 'مش مسجل';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toISOString().slice(0, 10);
}

export function RuleApprovalCompare({ rule }: { rule: RuleApproval | null | undefined }) {
  const pieces = useMemo(() => {
    if (!rule?.stale || !rule.sourceText || !rule.approvedSourceText) return null;
    return diffWords(rule.approvedSourceText, rule.sourceText);
  }, [rule]);

  if (!rule) return null;

  if (!rule.stale) {
    if (!rule.needsRederivation) return null;
    return (
      <p className="mt-2 rounded-md border border-[var(--border)] px-2 py-1 text-[11.5px]">
        القاعدة دي معتمدة، بس الميعاد ده محسوب قبل الاعتماد — محتاج إعادة حساب.
      </p>
    );
  }

  return (
    <div className="mt-2 rounded-md border border-[var(--border)] p-2">
      <p className="text-[11.5px] font-bold">النص القانوني اتغيّر بعد اعتماد القاعدة</p>
      <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
        الاعتماد: {when(rule.approvedAt)} {rule.approvedBy ? `· اعتمده ${rule.approvedBy}` : ''}
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <div className="text-[11px] font-bold">النص المعتمد</div>
          <p className="mt-1 text-[11.5px] leading-6">
            {(pieces?.left ?? [{ text: rule.approvedSourceText ?? '', kind: 'same' as const }]).map((p, i) => (
              <span
                key={i}
                style={
                  p.kind === 'removed'
                    ? { background: 'rgba(180, 60, 60, 0.18)', textDecoration: 'line-through' }
                    : undefined
                }
              >
                {p.text}
              </span>
            ))}
          </p>
        </div>
        <div>
          <div className="text-[11px] font-bold">النص الحالي</div>
          <p className="mt-1 text-[11.5px] leading-6">
            {(pieces?.right ?? [{ text: rule.sourceText ?? '', kind: 'same' as const }]).map((p, i) => (
              <span key={i} style={p.kind === 'added' ? { background: 'rgba(40, 120, 80, 0.20)' } : undefined}>
                {p.text}
              </span>
            ))}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[11.5px]">اعتماد النص الجديد مطلوب قبل ما القاعدة تُحسب عليها مواعيد جديدة.</p>
    </div>
  );
}
