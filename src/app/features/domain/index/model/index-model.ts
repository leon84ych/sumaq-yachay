import type { DomainRaw } from '../../shared/model/domain-shared-model';
import { Domain } from "../../shared/model/domain-shared-model";



/**
 * Raw representation of an index entry as returned by the GAS backend
 */
export interface IndexRaw extends DomainRaw {
  chapter: string;
  theme: string;
  subtheme: string;
}


/**
 * Specific record model for domain index
 */
export interface IndexRecord extends Domain {
  chapter: string;
  theme: string;
  subtheme: string;
}


export type IndexRawValues = [
  string,   //id
  number,   //itemRow
  string,   //chapter
  string,   //theme
  string,   //subtheme
  string,   //tags
  string,   //contributor
  string,   //syncStatus
];