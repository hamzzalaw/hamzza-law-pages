// حالة توقيع المستند من صف الـAPI — تعريف واحد للشاشتين (صفحة القضية والأرشيف).
//
// الخادم بيرجّع `isSigned` و`signedAt` و`pendingSigner` في `GET /api/documents`
// وفي `GET /api/documents/:id`. القاعدة: **لو الحقل مش موجود، الحالة مش معروفة —
// «—» مش «مفيش توقيع»**. «مفيش توقيع» ادعاء، والغياب مش دليل عليه.
export type SignFields = {
  isSigned?: boolean | null;
  signedAt?: string | null;
  pendingSigner?: string | null;
};

export type SignState = { kind: 'signed' | 'pending' | 'none' | 'unknown'; label: string; at?: string | null };

export function signState(doc: SignFields): SignState {
  if (typeof doc.isSigned !== 'boolean') {
    // مستند عليه طلب معلّق ومفيش حقل isSigned؟ لسه معلومة حقيقية من الخادم.
    if (doc.pendingSigner) return { kind: 'pending', label: `مستني توقيع ${doc.pendingSigner}` };
    return { kind: 'unknown', label: '—' };
  }
  if (doc.isSigned) return { kind: 'signed', label: 'موقّع', at: doc.signedAt ?? null };
  if (doc.pendingSigner) return { kind: 'pending', label: `مستني توقيع ${doc.pendingSigner}` };
  return { kind: 'none', label: 'مفيش توقيع' };
}
