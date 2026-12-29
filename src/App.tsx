import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, ReactNode } from 'react';
import { Icon } from './components/Icon';
import type { IconName } from './components/Icon';
import { InstallAppButton } from './components/InstallAppButton';
import type { CompressionPreset } from './lib/compress';
import {
  downloadResult,
  formatBytes,
  fileToBytes,
  resultName,
  zipFiles,
} from './lib/files';
import type { OperationProgress, ResultFile } from './lib/files';
import type { ImageInput } from './lib/images';
import { allPages, parsePageList, parsePageRanges } from './lib/ranges';
import { licenseUrl } from './lib/assets';

type OperationId = 'merge' | 'split' | 'compress' | 'ocr' | 'pdf-to-images' | 'images-to-pdf';
type SplitMode = 'ranges' | 'every';
type OcrOutput = 'searchable' | 'text';

interface OperationConfig {
  id: OperationId;
  icon: IconName;
  title: string;
  description: string;
}

interface SelectedFile {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount?: number;
  signatureFieldCount: number;
}

interface DecryptedPdf {
  bytes: Uint8Array;
  pageCount: number;
  signatureFieldCount: number;
}

interface PendingPasswordRequest {
  fileName: string;
  validate: (password: string) => Promise<DecryptedPdf>;
  resolve: (result: DecryptedPdf | null) => void;
}

const operations: OperationConfig[] = [
  {
    id: 'merge',
    icon: 'merge',
    title: 'Объединить PDF',
    description: 'Соберите несколько PDF в один файл.',
  },
  {
    id: 'split',
    icon: 'split',
    title: 'Разделить PDF',
    description: 'Разделите документ по страницам или диапазонам.',
  },
  {
    id: 'compress',
    icon: 'compress',
    title: 'Сжать PDF',
    description: 'Уменьшите размер для отправки.',
  },
  {
    id: 'ocr',
    icon: 'ocr',
    title: 'OCR и поиск',
    description: 'Распознайте текст и добавьте поиск по PDF.',
  },
  {
    id: 'pdf-to-images',
    icon: 'image',
    title: 'PDF → изображения',
    description: 'Сохраните страницы как PNG или JPG.',
  },
  {
    id: 'images-to-pdf',
    icon: 'pdf',
    title: 'Изображения → PDF',
    description: 'Соберите снимки и сканы в один файл.',
  },
];

const presets: Array<{ id: CompressionPreset; label: string; description: string }> = [
  { id: 'screen', label: 'Экономичное', description: 'Минимальный размер для отправки' },
  { id: 'ebook', label: 'Баланс', description: 'Хорошо для чтения на экране' },
  { id: 'printer', label: 'Качество', description: 'Для печати и архивного хранения' },
];

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isEncryptedPdfError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /encrypted|password/i.test(message);
}

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  if (code === 'WRONG_PASSWORD') return 'Неверный пароль. Проверьте его и попробуйте ещё раз.';
  if (code === 'UNSUPPORTED_ENCRYPTION') return 'Этот тип шифрования PDF пока не поддерживается.';
  if (code === 'CORRUPT_PDF') return 'Не удалось прочитать PDF. Файл повреждён или имеет некорректную структуру.';
  if (code === 'WASM_ERROR') return 'Не удалось загрузить локальный модуль обработки PDF. Перезагрузите приложение и попробуйте ещё раз.';
  if (code === 'FILE_TOO_LARGE') return 'Зашифрованный PDF превышает лимит 10 МБ для безопасной расшифровки на устройстве.';
  if (/[А-Яа-яЁё]/.test(message)) return message;
  if (/unsupported.*(encryption|security)|security handler.*unsupported/i.test(message)) return 'Этот тип шифрования PDF пока не поддерживается.';
  if (/encrypt|password/i.test(message)) return 'Неверный пароль или PDF повреждён. Проверьте пароль и попробуйте ещё раз.';
  if (/invalid pdf|corrupt|unexpected end/i.test(message)) return 'Не удалось прочитать PDF. Проверьте, что файл не повреждён.';
  if (/network|fetch|failed to load/i.test(message)) return 'Не удалось загрузить локальный ресурс. Проверьте офлайн-кэш и перезагрузите страницу.';
  return 'Не удалось выполнить операцию. Проверьте файл и попробуйте ещё раз.';
}

function filesFromDataTransfer(dataTransfer: DataTransfer): File[] {
  const files = Array.from(dataTransfer.files ?? []);
  if (files.length) return files;
  return Array.from(dataTransfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
}

function FileDrop({
  multiple,
  accept,
  disabled,
  onFiles,
  images = false,
}: {
  multiple: boolean;
  accept: string;
  disabled: boolean;
  onFiles: (files: File[]) => void;
  images?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const files = !disabled && event.dataTransfer ? filesFromDataTransfer(event.dataTransfer) : [];
    setDragging(false);
    if (files.length) onFiles(files);
  };
  const dragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (disabled) return;
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    setDragging(true);
  };
  return (
    <div
      className={`file-drop${dragging ? ' is-dragging' : ''}`}
      onDragEnter={dragOver}
      onDragOver={dragOver}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <button type="button" className="file-drop-button" disabled={disabled} onClick={() => inputRef.current?.click()}>
        <span className="drop-icon"><Icon name={images ? 'image' : 'upload'} size={26} /></span>
        <span>
          <strong>{dragging ? 'Отпустите файлы' : images ? 'Выберите изображения' : multiple ? 'Выберите PDF-файлы' : 'Выберите PDF'}</strong>
          <span className="drop-hint">нажмите или перетащите сюда</span>
        </span>
      </button>
    </div>
  );
}

function SelectedFiles({
  files,
  reorder,
  disabled,
  onRemove,
  onMove,
}: {
  files: SelectedFile[];
  reorder: boolean;
  disabled: boolean;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  if (!files.length) return null;
  return (
    <div className="selected-files" aria-label="Выбранные файлы">
      {files.map((selected, index) => (
        <div className="selected-file" key={selected.id}>
          <span className="file-type-icon"><Icon name={isPdf(selected.file) ? 'pdf' : 'image'} size={21} /></span>
          <span className="selected-file-info">
            <strong title={selected.file.name}>{selected.file.name}</strong>
            <span>{formatBytes(selected.file.size)}{selected.pageCount ? ` · ${selected.pageCount} стр.` : ''}</span>
          </span>
          {reorder && (
            <span className="file-order-controls">
              <button type="button" aria-label={`Переместить ${selected.file.name} выше`} disabled={disabled || index === 0} onClick={() => onMove(selected.id, -1)}><Icon name="up" size={16} /></button>
              <button type="button" aria-label={`Переместить ${selected.file.name} ниже`} disabled={disabled || index === files.length - 1} onClick={() => onMove(selected.id, 1)}><Icon name="down" size={16} /></button>
            </span>
          )}
          <button type="button" className="icon-button" aria-label={`Удалить ${selected.file.name}`} disabled={disabled} onClick={() => onRemove(selected.id)}><Icon name="trash" size={17} /></button>
        </div>
      ))}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading"><h2 id="modal-title">{title}</h2><button type="button" className="icon-button" aria-label="Закрыть" onClick={onClose}><Icon name="close" /></button></div>
        <div className="modal-content">{children}</div>
      </section>
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState<OperationId>('merge');
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<OperationProgress>({ phase: '', progress: 0 });
  const [result, setResult] = useState<ResultFile | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode>('ranges');
  const [rangeValue, setRangeValue] = useState('1');
  const [imageRangeValue, setImageRangeValue] = useState('');
  const [preset, setPreset] = useState<CompressionPreset>('ebook');
  const [ocrOutput, setOcrOutput] = useState<OcrOutput>('searchable');
  const [ocrDpi, setOcrDpi] = useState(180);
  const [imageDpi, setImageDpi] = useState(150);
  const [imageFormat, setImageFormat] = useState<'png' | 'jpeg'>('png');
  const [imagesDpi, setImagesDpi] = useState(150);
  const [imagesOcr, setImagesOcr] = useState(false);
  const [modal, setModal] = useState<'licenses' | 'install' | null>(null);
  const [passwordRequest, setPasswordRequest] = useState<{ fileName: string } | null>(null);
  const [passwordValue, setPasswordValue] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordChecking, setPasswordChecking] = useState(false);
  const [signatureWarning, setSignatureWarning] = useState<string[] | null>(null);
  const signatureWarningConfirmedRef = useRef(false);
  const activeRef = useRef(active);
  const addingRef = useRef(false);
  const pendingPasswordRef = useRef<PendingPasswordRequest | null>(null);
  const compressionAbortRef = useRef<AbortController | null>(null);

  useEffect(() => { activeRef.current = active; }, [active]);

  const config = operations.find((operation) => operation.id === active) ?? operations[0];
  const pageCount = files[0]?.pageCount;
  const totalPages = files.reduce((sum, file) => sum + (file.pageCount ?? 0), 0);
  const multiple = active === 'merge' || active === 'images-to-pdf';
  const acceptsImages = active === 'images-to-pdf';

  const changeOperation = (id: OperationId) => {
    activeRef.current = id;
    setActive(id);
    setAdding(false);
    setFiles([]);
    setResult(null);
    setError(null);
    setProgress({ phase: '', progress: 0 });
    signatureWarningConfirmedRef.current = false;
    setSignatureWarning(null);
    if (window.matchMedia('(max-width: 740px)').matches) {
      window.requestAnimationFrame(() => {
        document.querySelector('.operation-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const requestPassword = (
    fileName: string,
    validate: (password: string) => Promise<DecryptedPdf>,
  ): Promise<DecryptedPdf | null> => new Promise<DecryptedPdf | null>((resolve) => {
    pendingPasswordRef.current = { fileName, validate, resolve };
    setPasswordRequest({ fileName });
    setPasswordValue('');
    setPasswordError(null);
    setPasswordChecking(false);
  });

  const finishPasswordRequest = (result: DecryptedPdf | null) => {
    const pending = pendingPasswordRef.current;
    if (!pending) return;
    pendingPasswordRef.current = null;
    setPasswordRequest(null);
    setPasswordValue('');
    setPasswordError(null);
    setPasswordChecking(false);
    pending.resolve(result);
  };

  const cancelPassword = () => finishPasswordRequest(null);

  const submitPassword = async () => {
    const pending = pendingPasswordRef.current;
    if (!pending || passwordChecking) return;
    setPasswordChecking(true);
    setPasswordError(null);
    try {
      const decrypted = await pending.validate(passwordValue);
      if (pendingPasswordRef.current === pending) finishPasswordRequest(decrypted);
    } catch (error) {
      if (pendingPasswordRef.current === pending) setPasswordError(friendlyError(error));
    } finally {
      if (pendingPasswordRef.current === pending) setPasswordChecking(false);
    }
  };

  const addFiles = async (incoming: File[]) => {
    if (!incoming.length || busy || addingRef.current || signatureWarning) return;
    addingRef.current = true;
    const targetOperation = activeRef.current;
    const canAppend = targetOperation === 'merge' || targetOperation === 'images-to-pdf';
    const selected = canAppend ? incoming : incoming.slice(0, 1);
    setAdding(true);
    setError(null);
    setResult(null);
    const additions: SelectedFile[] = [];
    try {
      for (const file of selected) {
        try {
          const bytes = await fileToBytes(file);
          let processedBytes = bytes;
          let pages: number | undefined;
          let signatureFieldCount = 0;
          if (isPdf(file)) {
            const {
              decryptPdf,
              getPdfPageCount,
              inspectPdfDocument,
              tryDecryptPdfWithoutPassword,
              assertQpdfInputSize,
              inspectPdfSecurity,
              QPDF_MAX_INPUT_BYTES,
            } = await import('./lib/pdf');
            if (bytes.byteLength > QPDF_MAX_INPUT_BYTES) {
              let security: { encrypted: boolean } | undefined;
              try {
                security = await inspectPdfSecurity(bytes);
              } catch {
                // Fall back to PDF.js below so malformed or unsupported PDFs retain their usual errors.
              }
              if (security?.encrypted) assertQpdfInputSize(bytes);
            }
            try {
              pages = await getPdfPageCount(bytes);
              const inspection = await inspectPdfDocument(bytes);
              signatureFieldCount = inspection.signatureFieldCount;
            } catch (error) {
              if (!isEncryptedPdfError(error)) {
                try {
                  const inspection = await inspectPdfDocument(bytes);
                  pages = inspection.pageCount;
                  signatureFieldCount = inspection.signatureFieldCount;
                } catch (pdfError) {
                  throw new Error(
                    'Не удалось прочитать PDF. Проверьте, что файл не повреждён и использует поддерживаемое шифрование.',
                    { cause: pdfError },
                  );
                }
              } else {
                // Catch encrypted files even if the QPDF preflight could not inspect their structure.
                assertQpdfInputSize(bytes);
                const unlocked = await tryDecryptPdfWithoutPassword(bytes);
                if (unlocked) {
                  processedBytes = unlocked.bytes;
                  pages = unlocked.pageCount;
                  signatureFieldCount = unlocked.signatureFieldCount;
                } else {
                  assertQpdfInputSize(bytes);
                  const decrypted = await requestPassword(
                    file.name,
                    async (password) => {
                      const inspection = await inspectPdfDocument(bytes, password);
                      const decryptedBytes = await decryptPdf(bytes, password);
                      const pageCount = await getPdfPageCount(decryptedBytes);
                      if (pageCount !== inspection.pageCount) {
                        throw new Error('Не удалось расшифровать PDF без потери страниц. Проверьте пароль или файл.');
                      }
                      return {
                        bytes: decryptedBytes,
                        pageCount,
                        signatureFieldCount: inspection.signatureFieldCount,
                      };
                    },
                  );
                  if (!decrypted) continue;
                  processedBytes = decrypted.bytes;
                  pages = decrypted.pageCount;
                  signatureFieldCount = decrypted.signatureFieldCount;
                }
              }
            }
          }
          additions.push({
            id: makeId(),
            file,
            bytes: processedBytes,
            pageCount: pages,
            signatureFieldCount,
          });
        } catch (caught) {
          // A bad file should not discard other valid files from the same batch.
          if (activeRef.current === targetOperation) setError(friendlyError(caught));
        }
        if (activeRef.current !== targetOperation) return;
      }
      if (activeRef.current !== targetOperation) return;
      setFiles((current) => {
        if (!additions.length) return current;
        return canAppend ? [...current, ...additions] : additions;
      });
    } catch (caught) {
      if (activeRef.current === targetOperation) setError(friendlyError(caught));
    } finally {
      addingRef.current = false;
      if (activeRef.current === targetOperation) setAdding(false);
    }
  };

  const removeFile = (id: string) => {
    if (signatureWarning) return;
    setFiles((current) => current.filter((file) => file.id !== id));
    signatureWarningConfirmedRef.current = false;
    setSignatureWarning(null);
    setResult(null);
    setError(null);
  };

  const moveFile = (id: string, direction: -1 | 1) => {
    setFiles((current) => {
      const index = current.findIndex((file) => file.id === id);
      const destination = index + direction;
      if (index < 0 || destination < 0 || destination >= current.length) return current;
      const next = [...current];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
    setResult(null);
  };

  const canRun = () => {
    if (busy || adding || !files.length) return false;
    if (active === 'merge') return files.length >= 2 && files.every((file) => isPdf(file.file));
    if (active === 'images-to-pdf') return files.length > 0;
    if (!isPdf(files[0].file)) return false;
    if ((active === 'split' || active === 'pdf-to-images') && !pageCount) return false;
    return true;
  };

  const runOperation = async () => {
    if (!canRun()) {
      signatureWarningConfirmedRef.current = false;
      return;
    }
    const signedFiles = files.filter((file) => file.signatureFieldCount > 0);
    if (signedFiles.length && !signatureWarningConfirmedRef.current) {
      setSignatureWarning(signedFiles.map((file) => file.file.name));
      return;
    }
    signatureWarningConfirmedRef.current = false;
    setSignatureWarning(null);
    setBusy(true);
    setError(null);
    setResult(null);
    setProgress({ phase: 'Начинаем работу', progress: 0 });
    const onProgress: (value: OperationProgress) => void = (value) => setProgress(value);
    try {
      if (active === 'merge') {
        const { mergePdfs } = await import('./lib/pdf');
        const bytes = await mergePdfs(files.map((file) => ({ name: file.file.name, bytes: file.bytes })));
        setResult({ name: resultName(files[0].file.name, 'merged'), bytes, mime: 'application/pdf' });
      } else if (active === 'split') {
        if (!pageCount) throw new Error('Сначала загрузите PDF.');
        const groups = splitMode === 'every'
          ? allPages(pageCount).map((page) => [page])
          : parsePageRanges(rangeValue, pageCount);
        const { splitPdf } = await import('./lib/pdf');
        const parts = await splitPdf(files[0].bytes, files[0].file.name, groups);
        onProgress({ phase: 'Собираем результат', progress: 1 });
        if (parts.length === 1) {
          setResult({ ...parts[0], mime: 'application/pdf' });
        } else {
          const bytes = await zipFiles(parts);
          setResult({ name: resultName(files[0].file.name, 'pages', 'zip'), bytes, mime: 'application/zip', note: `${parts.length} PDF-файлов в архиве` });
        }
      } else if (active === 'compress') {
        const { compressPdf } = await import('./lib/compress');
        const controller = new AbortController();
        compressionAbortRef.current = controller;
        const bytes = await compressPdf(files[0].bytes, preset, onProgress, controller.signal);
        const saved = files[0].file.size - bytes.length;
        setResult({
          name: resultName(files[0].file.name, 'compressed'),
          bytes,
          mime: 'application/pdf',
          originalSize: files[0].file.size,
          note: saved > 0 ? `Экономия: ${formatBytes(saved)}` : 'Итоговый файл не меньше исходника — попробуйте другой режим.',
        });
      } else if (active === 'ocr') {
        const { recognizePdf } = await import('./lib/ocr');
        const recognized = await recognizePdf(files[0].bytes, files[0].file.name, {
          dpi: ocrDpi,
          searchable: ocrOutput === 'searchable',
          onProgress,
        });
        if (ocrOutput === 'searchable' && recognized.bytes) {
          setResult({
            name: resultName(files[0].file.name, 'searchable'),
            bytes: recognized.bytes,
            mime: 'application/pdf',
            text: recognized.text,
            note: 'Исходные страницы сохранены, сверху добавлен невидимый текст.',
          });
        } else {
          const textBytes = new TextEncoder().encode(recognized.text);
          setResult({ name: resultName(files[0].file.name, 'text', 'txt'), bytes: textBytes, mime: 'text/plain;charset=utf-8', text: recognized.text });
        }
      } else if (active === 'pdf-to-images') {
        if (!pageCount) throw new Error('Сначала загрузите PDF.');
        const pages = imageRangeValue.trim() ? parsePageList(imageRangeValue, pageCount) : allPages(pageCount);
        const { pdfToImages } = await import('./lib/pdf');
        const bytes = await pdfToImages(files[0].bytes, files[0].file.name, { dpi: imageDpi, format: imageFormat, pages, onProgress });
        setResult({ name: resultName(files[0].file.name, 'images', 'zip'), bytes, mime: 'application/zip', note: `${pages.length} изображений в архиве` });
      } else {
        const { imagesToPdf } = await import('./lib/images');
        const inputs: ImageInput[] = files.map((file) => ({ file: file.file, bytes: file.bytes }));
        const recognized = await imagesToPdf(inputs, { dpi: imagesDpi, ocr: imagesOcr, onProgress });
        setResult({
          name: resultName(files[0].file.name, 'document'),
          bytes: recognized.bytes,
          mime: 'application/pdf',
          text: recognized.text,
          note: imagesOcr ? 'PDF создан с текстовым слоем rus+eng.' : 'PDF создан без распознавания текста.',
        });
      }
      onProgress({ phase: 'Готово', progress: 1 });
    } catch (caught) {
      if (caught instanceof Error && caught.name === 'AbortError') {
        setError(null);
        setProgress({ phase: 'Сжатие отменено', progress: 0 });
      } else {
        console.error(caught);
        setError(friendlyError(caught));
      }
    } finally {
      compressionAbortRef.current = null;
      setBusy(false);
    }
  };

  const cancelCompression = () => compressionAbortRef.current?.abort();

  const actionLabel = active === 'merge' ? 'Объединить PDF'
    : active === 'split' ? 'Разделить PDF'
      : active === 'compress' ? 'Сжать PDF'
        : active === 'ocr' ? (ocrOutput === 'searchable' ? 'Создать PDF с поиском' : 'Распознать текст')
          : active === 'pdf-to-images' ? 'Сохранить изображения' : 'Создать PDF';

  const downloadText = () => {
    if (!result?.text) return;
    downloadResult({
      name: resultName(files[0]?.file.name ?? 'document', 'text', 'txt'),
      bytes: new TextEncoder().encode(result.text),
      mime: 'text/plain;charset=utf-8',
    });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Полка PDF — главная">
          <span className="brand-mark"><Icon name="pdf" size={23} /></span>
          <span>Полка <strong>PDF</strong></span>
        </a>
        <div className="topbar-actions">
          <span className="offline-badge"><span className="status-dot" />Офлайн</span>
          <InstallAppButton onInstructions={() => setModal('install')} />
        </div>
      </header>

      <main>
        <section className="workspace" aria-label="Рабочее пространство PDF">
          <div className="workspace-heading">
            <h1>Выберите операцию</h1>
            <span>Файлы остаются на устройстве</span>
          </div>
          <nav className="operation-grid" aria-label="Операции с PDF">
            {operations.map((operation) => (
              <button
                type="button"
                key={operation.id}
                className={`operation-card${active === operation.id ? ' active' : ''}`}
                aria-pressed={active === operation.id}
                onClick={() => changeOperation(operation.id)}
                disabled={busy || adding}
              >
                <span className="operation-card-icon"><Icon name={operation.icon} size={22} /></span>
                <span className="operation-card-copy">
                  <strong>{operation.title}</strong>
                  <span>{operation.description}</span>
                </span>
                <Icon name="arrow" size={17} className="operation-card-arrow" />
              </button>
            ))}
          </nav>

          <section className="operation-panel">
            <div className="panel-heading">
              <div><h2>{config.title}</h2><p>{config.description}</p></div>
            </div>

            <FileDrop
              multiple={multiple}
              accept={acceptsImages ? '.png,.jpg,.jpeg,.webp,image/*' : '.pdf,application/pdf'}
              disabled={busy || adding}
              onFiles={(incoming) => void addFiles(incoming)}
              images={acceptsImages}
            />
            {adding && <div className="inline-status"><span className="spinner" />Читаем файлы на устройстве…</div>}
            <SelectedFiles files={files} reorder={multiple} disabled={busy || adding} onRemove={removeFile} onMove={moveFile} />

            {active === 'merge' && files.length > 0 && (
              <div className="info-note"><Icon name="info" size={17} /><span>Порядок файлов можно изменить стрелками. Всего страниц: <strong>{totalPages || '—'}</strong>.</span></div>
            )}

            {active === 'split' && (
              <div className="options-block">
                <label className="field-label">Как разделить документ?</label>
                <div className="segmented-control">
                  <button type="button" className={splitMode === 'ranges' ? 'selected' : ''} onClick={() => setSplitMode('ranges')}>Выбранные диапазоны</button>
                  <button type="button" className={splitMode === 'every' ? 'selected' : ''} onClick={() => setSplitMode('every')}>Каждая страница отдельно</button>
                </div>
                {splitMode === 'ranges' && <label className="field"><span>Страницы</span><input value={rangeValue} onChange={(event) => setRangeValue(event.target.value)} placeholder="Например: 1, 3–5" disabled={!pageCount || busy} /><small>Номера через запятую, диапазоны через дефис. {pageCount ? `Доступно: 1–${pageCount}.` : 'Загрузите PDF.'}</small></label>}
                {splitMode === 'every' && <div className="info-note"><Icon name="info" size={17} /><span>Будет создан ZIP-архив с отдельным PDF для каждой страницы{pageCount ? ` (${pageCount} шт.)` : ''}.</span></div>}
              </div>
            )}

            {active === 'compress' && (
              <div className="options-block">
                <label className="field-label">Режим сжатия</label>
                <div className="preset-grid">
                  {presets.map((item) => <button type="button" key={item.id} className={`preset-card${preset === item.id ? ' selected' : ''}`} onClick={() => setPreset(item.id)} disabled={busy}><span className="preset-radio" /><span><strong>{item.label}</strong><small>{item.description}</small></span></button>)}
                </div>
                <div className="info-note"><Icon name="shield" size={17} /><span>Для сжатия используется Ghostscript WASM. Исходный файл не изменяется.</span></div>
              </div>
            )}

            {active === 'ocr' && (
              <div className="options-block ocr-options">
                <div className="option-row"><label className="field-label">Результат</label><div className="segmented-control"><button type="button" className={ocrOutput === 'searchable' ? 'selected' : ''} onClick={() => setOcrOutput('searchable')}>PDF с поиском</button><button type="button" className={ocrOutput === 'text' ? 'selected' : ''} onClick={() => setOcrOutput('text')}>Только текст</button></div></div>
                <label className="field"><span>Качество распознавания</span><select value={ocrDpi} onChange={(event) => setOcrDpi(Number(event.target.value))} disabled={busy}><option value={150}>150 DPI · быстрее</option><option value={180}>180 DPI · баланс</option><option value={300}>300 DPI · максимум</option></select></label>
                <div className="language-chip"><Icon name="check" size={16} /> Языки: русский + английский</div>
                <div className="info-note"><Icon name="info" size={17} /><span>{ocrOutput === 'searchable' ? 'Страницы останутся исходными. Невидимый слой позволит искать и копировать текст.' : 'Текст будет сохранён в отдельном TXT-файле.'} OCR может занимать время на больших документах.</span></div>
              </div>
            )}

            {active === 'pdf-to-images' && (
              <div className="options-block option-grid">
                <label className="field"><span>Формат</span><select value={imageFormat} onChange={(event) => setImageFormat(event.target.value as 'png' | 'jpeg')} disabled={busy}><option value="png">PNG · без потерь</option><option value="jpeg">JPG · меньше размер</option></select></label>
                <label className="field"><span>Разрешение</span><select value={imageDpi} onChange={(event) => setImageDpi(Number(event.target.value))} disabled={busy}><option value={120}>120 DPI</option><option value={150}>150 DPI</option><option value={200}>200 DPI</option><option value={300}>300 DPI</option></select></label>
                <label className="field field-wide"><span>Страницы</span><input value={imageRangeValue} onChange={(event) => setImageRangeValue(event.target.value)} placeholder={pageCount ? `Все страницы (1–${pageCount})` : 'Загрузите PDF'} disabled={!pageCount || busy} /><small>Оставьте пустым для всех страниц или укажите 1, 3–5.</small></label>
              </div>
            )}

            {active === 'images-to-pdf' && (
              <div className="options-block option-grid">
                <label className="field"><span>Разрешение страниц</span><select value={imagesDpi} onChange={(event) => setImagesDpi(Number(event.target.value))} disabled={busy}><option value={120}>120 DPI</option><option value={150}>150 DPI</option><option value={300}>300 DPI</option></select></label>
                <label className="checkbox-field field-wide"><input type="checkbox" checked={imagesOcr} onChange={(event) => setImagesOcr(event.target.checked)} disabled={busy} /><span><strong>Добавить текстовый слой (OCR)</strong><small>Русский + английский. Может занять время.</small></span></label>
              </div>
            )}

            {error && <div className="alert alert-error" role="alert"><Icon name="info" size={19} /><span>{error}</span><button type="button" className="icon-button" aria-label="Скрыть ошибку" onClick={() => setError(null)}><Icon name="close" size={16} /></button></div>}

            {busy && <div className="progress-block" role="status"><div className="progress-heading"><span className="spinner" /><strong>{progress.phase || 'Работаем…'}</strong>{progress.indeterminate ? <span className="progress-live">Выполняется</span> : <span>{Math.round(progress.progress * 100)}%</span>}{active === 'compress' && <button type="button" className="text-button" onClick={cancelCompression}>Отменить</button>}</div><div className={`progress-track${progress.indeterminate ? ' is-indeterminate' : ''}`}><span style={progress.indeterminate ? undefined : { width: `${Math.max(4, Math.min(100, progress.progress * 100))}%` }} /></div>{progress.totalPages && <small>Страница {progress.page} из {progress.totalPages}</small>}</div>}

            {result && !busy && (
              <div className="result-card">
                <span className="result-check"><Icon name="check" size={24} /></span>
                <div className="result-info"><strong title={result.name}>{result.name}</strong><span>{formatBytes(result.bytes.length)}{result.originalSize ? ` · было ${formatBytes(result.originalSize)}` : ''}</span>{result.note && <small>{result.note}</small>}</div>
                <div className="result-actions"><button type="button" className="primary-button small" onClick={() => downloadResult(result)}><Icon name="download" size={17} />Скачать</button>{result.text && <button type="button" className="text-button" onClick={downloadText}>Текст</button>}</div>
                {result.text && <details className="text-preview"><summary>Предпросмотр распознанного текста</summary><pre>{result.text}</pre></details>}
              </div>
            )}

            <div className="panel-footer">
              <button type="button" className="primary-button" disabled={!canRun()} onClick={() => void runOperation()}>{busy ? <><span className="spinner light" />Выполняем…</> : <><Icon name={active === 'pdf-to-images' ? 'download' : 'arrow'} size={18} />{actionLabel}</>}</button>
            </div>
            {!canRun() && !busy && <p className="run-hint">{active === 'merge' ? 'Выберите минимум два PDF-файла.' : active === 'images-to-pdf' ? 'Выберите хотя бы одно изображение.' : 'Загрузите PDF-файл, чтобы продолжить.'}</p>}
          </section>
        </section>

      </main>

      <footer>
        <span>Полка PDF</span>
        <div className="footer-actions">
          <button type="button" className="text-button" onClick={() => setModal('licenses')}>Лицензии</button>
          <a href="https://github.com/DISKLAY/Histologi_arm" target="_blank" rel="noreferrer">Открытый код на GitHub <Icon name="arrow" size={14} /></a>
        </div>
      </footer>

      {signatureWarning && (
        <Modal
          title="Обнаружены поля цифровой подписи"
          onClose={() => {
            signatureWarningConfirmedRef.current = false;
            setSignatureWarning(null);
          }}
        >
          <p>В выбранных PDF есть поля цифровой подписи. Они могут быть пустыми или содержать подпись.</p>
          <p>Обработка изменит документ. Даже если видимое изображение подписи сохранится, её криптографическая действительность после изменения PDF не сохранится.</p>
          <ul className="signature-warning-files">
            {signatureWarning.map((name, index) => <li key={name + index}>{name}</li>)}
          </ul>
          <p className="modal-note">Если важно сохранить действительность подписей, отмените операцию и оставьте исходные файлы без изменений.</p>
          <div className="password-actions">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                signatureWarningConfirmedRef.current = false;
                setSignatureWarning(null);
              }}
            >Отмена</button>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                signatureWarningConfirmedRef.current = true;
                setSignatureWarning(null);
                void runOperation();
              }}
            >Продолжить</button>
          </div>
        </Modal>
      )}

      {passwordRequest && (
        <Modal title="Введите пароль PDF" onClose={() => { if (!passwordChecking) cancelPassword(); }}>
          <form onSubmit={(event) => { event.preventDefault(); void submitPassword(); }}>
            <p>Для файла <strong className="password-file-name">{passwordRequest.fileName}</strong> нужен пароль.</p>
            <label className="field password-field">
              <span>Пароль</span>
              <input
                type="password"
                value={passwordValue}
                onChange={(event) => { setPasswordValue(event.target.value); setPasswordError(null); }}
                disabled={passwordChecking}
                autoFocus
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            {passwordError && <div className="alert alert-error" role="alert">{passwordError}</div>}
            <p className="modal-note">Пароль обрабатывается только на вашем устройстве и не сохраняется. Исходный файл не изменяется, результат будет без пароля.</p>
            <div className="password-actions">
              <button type="button" className="text-button" onClick={cancelPassword} disabled={passwordChecking}>Отмена</button>
              <button type="submit" className="primary-button" disabled={passwordChecking}>{passwordChecking ? 'Открываем…' : 'Открыть PDF'}</button>
            </div>
          </form>
        </Modal>
      )}
      {modal === 'install' && (
        <Modal title="Установить Полка PDF" onClose={() => setModal(null)}>
          <div className="install-instructions">
            <p><strong>Android / Chrome</strong>Откройте меню ⋮ и выберите «Установить приложение» или «Добавить на главный экран».</p>
            <p><strong>iPhone / iPad / Safari</strong>Нажмите «Поделиться» → «На экран “Домой”».</p>
            <p><strong>Компьютер</strong>Нажмите значок установки в адресной строке или выберите «Установить Полка PDF» в меню браузера.</p>
          </div>
          <p className="modal-note">Если нативная кнопка установки недоступна, используйте эти шаги. После установки приложение откроется без адресной строки браузера, а офлайн-режим будет доступен после первой загрузки.</p>
        </Modal>
      )}
      {modal === 'licenses' && <Modal title="Лицензии и исходные материалы" onClose={() => setModal(null)}><div className="license-list"><div><strong>Ghostscript / GhostPDL</strong><p>AGPL-3.0-or-later. Версия WASM: 1.1.0; исходный GhostPDL: коммит <code>2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63</code>.</p><a href={licenseUrl('ghostpdl-LICENSE.txt')} target="_blank" rel="noreferrer">Текст лицензии</a><a href={licenseUrl('ghostpdl-source.md')} target="_blank" rel="noreferrer">Исходный код и сборка</a></div><div><strong>Tesseract.js и языковые модели</strong><p>Apache-2.0 и MIT. Worker, WASM-ядро и модели rus+eng хранятся локально.</p><a href={licenseUrl('tesseract.js-LICENSE.txt')} target="_blank" rel="noreferrer">Лицензия Tesseract.js</a></div><div><strong>QPDF WASM</strong><p>QPDF 12.2.0 и обёртка для локальной расшифровки PDF. Лицензии MIT и Apache-2.0; дополнительные уведомления о zlib и libjpeg-turbo.</p><a href={licenseUrl('qpdf-wasm-LICENSE.txt')} target="_blank" rel="noreferrer">Лицензия обёртки QPDF WASM</a><a href={licenseUrl('qpdf-third-party-notices.txt')} target="_blank" rel="noreferrer">Сторонние лицензии QPDF</a></div><div><strong>PDF.js и pdf-lib</strong><p>Apache-2.0 и MIT соответственно. Полные уведомления доступны в разделе исходных материалов.</p><a href={licenseUrl('pdfjs-dist-LICENSE.txt')} target="_blank" rel="noreferrer">Лицензия PDF.js</a><a href={licenseUrl('pdf-lib-LICENSE.txt')} target="_blank" rel="noreferrer">Лицензия pdf-lib</a></div></div><p className="modal-note">Исходники GhostPDL и сборочные материалы зафиксированы по точному коммиту в <a href={licenseUrl('notices.md')} target="_blank" rel="noreferrer">полных уведомлениях</a>.</p></Modal>}
    </div>
  );
}
