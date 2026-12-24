import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie: an item that stands for one paper (for example a purchase
 * contract) takes only a file of that paper. A file whose paper was not
 * recognised is not it either. An item without a paper is never refused here.
 */
export function tiePaperAgrees(filePaper: string | null, itemPaper: string | null | undefined): 'paper_differs' | null {
  if (!itemPaper) return null;
  return filePaper === itemPaper ? null : failed('tie_paper_agrees', 'paper_differs');
}
