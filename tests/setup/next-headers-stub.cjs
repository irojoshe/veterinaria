'use strict'

// Stub mínimo de next/headers para tests de integración fuera de Next.
// createSupabaseAdminClient no llama a cookies(); sólo se necesita que el
// import del módulo no falle.
module.exports = {
  cookies: async () => ({
    getAll: () => [],
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Map(),
  draftMode: async () => ({
    isEnabled: false,
    enable: () => {},
    disable: () => {},
  }),
}
