/**
 * validate_classification: a list item that stands for one paper (openspec
 * `document-papers`) takes only a file of that paper. A file with another
 * paper, or with no paper, is not it: the match is dropped. Runs when the
 * earlier checks kept the match and the item carries a paper.
 */
export function matchedPaperAgrees(filePaper: string | null, row: { paper_key?: string | null }): string | null {
  if (filePaper === row.paper_key) return null;
  return filePaper === null ? 'file paper not identified' : `papers differ: the file is "${filePaper}", the item is "${row.paper_key}"`;
}
