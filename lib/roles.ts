// Arabic labels for the role codes the API sends. One place, so a new role or a
// renamed one is a single edit instead of a hunt through the screens.

/** Account roles (`me.roles`, `/admin/users`). */
export const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'مدير المكتب',
  LAWYER: 'محامي',
  SECRETARY: 'موظف إداري',
  ACCOUNTANT: 'محاسب',
};

/** Roles a lawyer can hold on one case (`case.lawyers[].role`). */
export const CASE_ROLE_LABEL: Record<string, string> = {
  RESPONSIBLE: 'المحامي المسؤول',
  LEAD: 'المحامي المسؤول',
  ASSISTANT: 'محامٍ مساعد',
};

/** Human label for an account role, falling back to the raw code. */
export function roleLabel(code: string): string {
  return ROLE_LABEL[code] ?? code;
}

/** Human label for a case role, falling back to the raw code. */
export function caseRoleLabel(code: string): string {
  return CASE_ROLE_LABEL[code] ?? code;
}
