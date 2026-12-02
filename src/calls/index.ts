// Service calls: REST, SOAP, and databases behind one request/response shape.
export {
  closeDatabases,
  getAdapter,
  httpAdapter,
  listAdapters,
  registerAdapter,
  soapAdapter,
  soapEnvelope,
  sqliteAdapter,
} from './adapters.ts';
export {
  BODY_LIMIT,
  bindSql,
  type CallOptions,
  call,
  callsDir,
  defineCall,
  definitionEffect,
  getDefinition,
  listDefinitions,
  protocolOf,
  resolveRequest,
} from './call.ts';
export {
  closePools,
  mongoAdapter,
  mssqlAdapter,
  mysqlAdapter,
  oracleAdapter,
  placeholders,
  postgresAdapter,
  setDriverLoader,
} from './dbadapters.ts';
export { ops } from './ops.ts';
export type { Adapter, AdapterOptions, CallDefinition, CallRequest, CallResponse } from './types.ts';
export { escapeXml, parseXml } from './xml.ts';
