/** Globals de Deno mínimos para el typecheck bajo tsconfig.test (Node).
 * En el runtime real de Edge Functions la global existe de fábrica. */
declare const Deno: {
  env: { get(nombre: string): string | undefined }
  serve(handler: (req: Request) => Response | Promise<Response>): void
}
