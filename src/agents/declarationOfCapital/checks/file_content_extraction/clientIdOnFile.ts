/**
 * verify_extraction, `client_id_on_file`: the client has an id number on file
 * to compare the printed ids with. Runs when an owner has a printed id and
 * the ids could not be compared. Reported so the trace shows why; it never
 * decides the verdict: a client card without an id must not stop every
 * document.
 */
export function clientIdOnFile(clientId: string): string | null {
  if (clientId !== '') return null;
  return 'ללקוח אין מספר תעודת זהות רשום — לא בפרטי הכניסה לרשות המסים ולא בכרטיס ה-CRM ב-monday — ולכן לא ניתן היה להשוות את המספרים שבמסמך';
}
