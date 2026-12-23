/**
 * A file tie of a new list item: the file is not a file that holds several
 * documents and was cut into parts. Each part is tied on its own.
 */
export function tieFileNotSplitParent(splitParent: boolean): 'split_parent' | null {
  return splitParent ? 'split_parent' : null;
}
