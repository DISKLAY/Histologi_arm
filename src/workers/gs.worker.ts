import createGs from '@jspawn/ghostscript-wasm/gs.js';
import wasmUrl from '@jspawn/ghostscript-wasm/gs.wasm?url';
import { compressWithGs, type GsFactory, type GsPreset, type GsRuntime } from '../pdf/ghostscript';

interface Request {
  id: number;
  input: Uint8Array;
  preset: GsPreset;
}

interface WorkerScope {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent<Request>) => void) | null;
}

const scope = self as unknown as WorkerScope;

let compiled: Promise<WebAssembly.Module> | undefined;

/** WASM компилируется один раз на worker; каждое задание получает свежий экземпляр. */
function getModule(): Promise<WebAssembly.Module> {
  compiled ??= fetch(wasmUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`Не удалось загрузить движок сжатия (${response.status})`);
      return response.arrayBuffer();
    })
    .then((bytes) => WebAssembly.compile(bytes));
  return compiled;
}

const factory: GsFactory = async () => {
  const module = await getModule();
  return createGs({
    print: () => undefined,
    printErr: () => undefined,
    noInitialRun: true,
    instantiateWasm: (imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance, mod: WebAssembly.Module) => void) => {
      WebAssembly.instantiate(module, imports).then((instance) => done(instance, module));
      return {};
    },
  }) as Promise<GsRuntime>;
};

scope.onmessage = async (event) => {
  const { id, input, preset } = event.data;
  try {
    const result = await compressWithGs(input, preset, factory);
    scope.postMessage({ id, ok: true, result });
  } catch (error) {
    scope.postMessage({ id, ok: false, error: (error as Error).message });
  }
};
