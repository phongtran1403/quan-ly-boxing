import { db } from './db';
import { Repository } from './repository';

export { db };
export const repository = new Repository(db);
