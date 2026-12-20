// تسميات `kind` للبنود المالية — مكان واحد.
// القيم الأربعة دي هي اللي بيرجّعها البرودكشن (اتأكدت من عقد /finance/summary على 0882729).
// كانت مكرّرة في FinanceScreen وFeeTable، وواحدة منهم بس اللي اتحدّثت في مرة — فظهر
// COURT_FEE وEXPERT_DEPOSIT بكودهم الإنجليزي في الجدول. أي قيمة جديدة تتضاف هنا.
export const FEE_KIND_LABEL: Record<string, string> = {
  FEE: 'أتعاب',
  EXPENSE: 'مصاريف',
  COURT_FEE: 'رسوم محكمة',
  EXPERT_DEPOSIT: 'أمانة خبير',
};

/** تسمية عربية للنوع، وبترجع الكود نفسه لأي قيمة مش معروفة. */
export function feeKindLabel(kind: string): string {
  return FEE_KIND_LABEL[kind] ?? kind;
}
