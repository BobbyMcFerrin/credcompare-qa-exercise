import type { Lender } from '../shared/types';
import type { Db } from './db';

export interface AppContext {
  db: Db;
  lenders: Lender[];
  /** The current time. Tests can replace it to control expiry and age checks. */
  now: () => Date;
}
