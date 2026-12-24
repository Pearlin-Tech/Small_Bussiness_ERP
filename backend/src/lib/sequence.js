// Document numbering. Starts after the current row count (and any minimum, e.g. the invoice counter),
// then skips any number that is already taken, so legacy or gapped data can never produce a duplicate.
// Call inside a transaction that has locked the business row (see lockBusiness in erpRoutes.js).
export async function nextDocumentNumber(db, { businessId, model, field, prefix, minSeq = 1, width = 4 }) {
  const total = await db[model].count({ where: { businessId } });
  let seq = Math.max(total + 1, minSeq);
  const format = (n) => `${prefix}${String(n).padStart(width, '0')}`;
  while ((await db[model].count({ where: { businessId, [field]: format(seq) } })) > 0) {
    seq += 1;
  }
  return { seq, number: format(seq) };
}
