// Service calls: REST, SOAP, and databases behind one request/response shape.
export { closeDatabases, registerAdapter, setCallNetwork } from './adapters.ts';
export {
  bindSql,
  call,
  defineCall,
  definitionEffect,
  listDefinitions,
  protocolOf,
  resolveRequest,
} from './call.ts';
export { closePools, placeholders, setDriverLoader } from './dbadapters.ts';
export { ops } from './ops.ts';
export {
  checkService,
  checkServices,
  HEALTH_SPEC,
  readServices,
  setProfileServices,
  SERVICES_FILE,
  type Service,
} from './services.ts';
export type { CallDefinition, CallRequest, CallResponse } from './types.ts';
export { escapeXml, parseXml } from './xml.ts';
