// Service calls: REST, SOAP, and databases behind one request/response shape.
export {
  type CallNetwork,
  closeDatabases,
  getAdapter,
  httpAdapter,
  listAdapters,
  registerAdapter,
  setCallNetwork,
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
export {
  type CheckResult,
  checkService,
  checkServices,
  HEALTH_SPEC,
  readServices,
  setProfileServices,
  SERVICES_FILE,
  type Service,
} from './services.ts';
export type { Adapter, AdapterOptions, CallDefinition, CallRequest, CallResponse } from './types.ts';
export { escapeXml, parseXml } from './xml.ts';
