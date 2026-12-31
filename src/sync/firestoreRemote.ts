import { FirebaseError } from 'firebase/app';
import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type CollectionReference,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import { recordSchemas, type TableName } from '../domain/schema';
import { RejectedError, type Branch, type RemoteRecord, type RemoteStore } from './engine';

/**
 * Phần dùng chung nằm ở records/{bảng}__{mã}, sổ của từng HLV ở ledgers/{HLV}/records/….
 * Ai đọc, ghi được gì do firestore.rules quyết định.
 */
function recordsOf(firestore: Firestore, branch: Branch): CollectionReference {
  return branch === 'shared'
    ? collection(firestore, 'records')
    : collection(firestore, 'ledgers', branch.slice('ledger:'.length), 'records');
}

function toRemoteRecord(value: DocumentData): RemoteRecord | null {
  if (!Object.hasOwn(recordSchemas, value.table)) return null;
  return {
    table: value.table as TableName,
    id: String(value.id),
    updatedAt: Number(value.updatedAt),
    data: value.data as Record<string, unknown>,
  };
}

export function createFirestoreRemote(firestore: Firestore): RemoteStore {
  return {
    subscribe(branch, since, onBatch, onError) {
      const changes = query(
        recordsOf(firestore, branch),
        where('syncedAt', '>', Timestamp.fromMillis(since)),
        orderBy('syncedAt'),
      );
      return onSnapshot(
        changes,
        { includeMetadataChanges: true },
        (snapshot) => {
          const batch: RemoteRecord[] = [];
          let cursor = 0;
          for (const change of snapshot.docChanges()) {
            if (change.type === 'removed') continue;
            const value = change.doc.data();
            const syncedAt: unknown = value.syncedAt;
            const record = toRemoteRecord(value);
            if (!(syncedAt instanceof Timestamp) || !record) continue;
            cursor = Math.max(cursor, syncedAt.toMillis());
            batch.push(record);
          }
          onBatch(batch, cursor, !snapshot.metadata.fromCache);
        },
        onError,
      );
    },

    async push(branch, record) {
      const reference = doc(recordsOf(firestore, branch), `${record.table}__${record.id}`);
      try {
        await runTransaction(firestore, async (transaction) => {
          const existing = await transaction.get(reference);
          if (existing.exists() && Number(existing.data().updatedAt) >= record.updatedAt) return;
          transaction.set(reference, { ...record, syncedAt: serverTimestamp() });
        });
      } catch (error) {
        if (error instanceof FirebaseError && error.code === 'permission-denied')
          throw new RejectedError(error.message);
        throw error;
      }
    },

    async read(branch, table, id) {
      const snapshot = await getDocFromServer(doc(recordsOf(firestore, branch), `${table}__${id}`));
      return snapshot.exists() ? toRemoteRecord(snapshot.data()) : null;
    },
  };
}
