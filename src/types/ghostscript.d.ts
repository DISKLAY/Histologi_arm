// Типы для сборки Ghostscript WASM (@jspawn/ghostscript-wasm). Пакет не содержит .d.ts.
declare module '@jspawn/ghostscript-wasm/gs.js' {
  const createGs: (options?: Record<string, unknown>) => Promise<unknown>;
  export default createGs;
}
