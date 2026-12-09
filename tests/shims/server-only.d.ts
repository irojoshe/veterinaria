// El paquete `server-only` no existe como módulo real: Next lo declara en su
// ambient types y en runtime sólo marca el módulo como servidor. Este shim
// satisface a `tsc` para la compilación de pruebas (el runtime usa el stub
// de tests/setup/register.cjs).
declare module 'server-only' {}
