import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie: the document type the analysis gave the file agrees with the
 * type of the list item. For a new item the two types are equal. For an
 * existing item that names no company, they are equal or the file type is
 * one that also proves the item type (a bank report for a mortgage item); an
 * item that names a company is judged by the company instead.
 */
export function tieTypeAgrees(agrees: boolean): 'type_differs' | null {
  return agrees ? null : failed('tie_type_agrees', 'type_differs');
}
