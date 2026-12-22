export interface PersistenceMapper<TRecord, TRaw, TRowValues> {
  toRecord(raw: TRaw): TRecord;
  toRaw(record: TRecord): TRaw;
  toRowValues(record: TRecord): TRowValues;
}
