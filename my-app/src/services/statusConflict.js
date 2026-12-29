// Робота № 13: чи є запис черги конфліктом статусу (старі записи мають лише текст issue).
const legacyConflict = 'Статус змінився в іншій вкладці.';

export function isStatusConflict(edit) {
  if (edit.issueStatus === undefined) {
    return edit.issue === legacyConflict;
  }
  return edit.issueStatus === 409;
}
