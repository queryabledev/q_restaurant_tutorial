export class LogEntry {
  constructor({ uuid, creation_date, table_key, table_name, operation }) {
    this.uuid = uuid;
    this.creation_date = creation_date;
    this.table_key = table_key;
    this.table_name = table_name;
    this.operation = operation;
  }
}
