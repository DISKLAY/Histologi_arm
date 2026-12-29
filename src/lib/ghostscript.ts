import ghostscriptWasmUrl from '@okathira/ghostpdl-wasm/gs.wasm?url';

interface GhostscriptModule {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink?(path: string): void;
  };
  callMain(args: string[]): number;
}

export class GhostscriptError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'GhostscriptError';
    this.status = status;
  }
}

let ghostscriptPromise: Promise<GhostscriptModule> | undefined;
let fileCounter = 0;

async function loadGhostscript(): Promise<GhostscriptModule> {
  if (!ghostscriptPromise) {
    ghostscriptPromise = (async () => {
      const [{ default: load }, response] = await Promise.all([
        import('@okathira/ghostpdl-wasm'),
        fetch(ghostscriptWasmUrl),
      ]);
      if (!response.ok) throw new Error('Не удалось загрузить локальный Ghostscript WASM.');
      const wasmBinary = await response.arrayBuffer();
      return load({ wasmBinary }) as Promise<GhostscriptModule>;
    })().catch((error) => {
      ghostscriptPromise = undefined;
      throw error;
    });
  }
  return ghostscriptPromise;
}

function removeFile(ghostscript: GhostscriptModule, path: string): void {
  try {
    ghostscript.FS.unlink?.(path);
  } catch {
    // The file may not have been created when Ghostscript rejected the input.
  }
}

export async function runGhostscript(
  input: Uint8Array,
  args: string[],
): Promise<Uint8Array> {
  const ghostscript = await loadGhostscript();
  const id = ++fileCounter;
  const inputPath = `polka-input-${id}.pdf`;
  const outputPath = `polka-output-${id}.pdf`;

  try {
    ghostscript.FS.writeFile(inputPath, input);
    let status: number;
    try {
      status = ghostscript.callMain([
        ...args,
        `-sOutputFile=${outputPath}`,
        inputPath,
      ]);
    } catch (error) {
      throw new GhostscriptError(`Ghostscript не смог обработать документ: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (status !== 0) {
      throw new GhostscriptError(`Ghostscript завершился с кодом ${status}.`, status);
    }
    const output = ghostscript.FS.readFile(outputPath);
    if (!output?.length) throw new GhostscriptError('Ghostscript не вернул PDF.');
    return output.slice();
  } finally {
    removeFile(ghostscript, inputPath);
    removeFile(ghostscript, outputPath);
  }
}
