import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, ReactNode } from 'react';
import { Icon } from './components/Icon';
import { InstallAppButton } from './components/InstallAppButton';
import type { IconName } from './components/Icon';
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
  label: string;
  title: string;
  description: string;
  icon: IconName;
}

interface SelectedFile {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount?: number;
}

const operations: OperationConfig[] = [
  {
    id: 'merge',
    label: 'Объединить',
    title: 'Объединить PDF',
    description: 'Соберите несколько документов в одном файле и задайте порядок страниц.',
    icon: 'merge',
  },
  {
    id: 'split',
    label: 'Разделить',
    title: 'Разделить PDF',
    description: 'Извлеките нужные страницы или разделите документ на отдельные файлы.',
    icon: 'split',
  },
  {
    id: 'compress',
    label: 'Сжать',
    title: 'Сжать PDF',
    description: 'Уменьшите размер документа локально, не отправляя его на сервер.',
    icon: 'compress',
  },
  {
    id: 'ocr',
    label: 'OCR и поиск',
    title: 'Сделать PDF доступным для поиска',
    description: 'Распознайте русский и английский текст и добавьте невидимый текстовый слой.',
    icon: 'ocr',
  },
  {
    id: 'pdf-to-images',
    label: 'PDF → изображения',
    title: 'Сохранить страницы как изображения',
    description: 'Получите PNG или JPG каждой страницы и ZIP-архив с результатом.',
    icon: 'image',
  },
  {
    id: 'images-to-pdf',
    label: 'Изображения → PDF',
    title: 'Создать PDF из изображений',
    description: 'Объедините снимки и сканы в документ, при желании добавив OCR.',
    icon: 'pdf',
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

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/[А-Яа-яЁё]/.test(message)) return message;
  if (/encrypt|password/i.test(message)) return 'PDF защищён паролем. Снимите защиту и попробуйте снова.';
  if (/invalid pdf|corrupt|unexpected end/i.test(message)) return 'Не удалось прочитать PDF. Проверьте, что файл не повреждён.';
  if (/network|fetch|failed to load/i.test(message)) return 'Не удалось загрузить локальный ресурс. Проверьте офлайн-кэш и перезагрузите страницу.';
  return 'Не удалось выполнить операцию. Проверьте файл и попробуйте ещё раз.';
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
    setDragging(false);
    if (!disabled) onFiles(Array.from(event.dataTransfer.files));
  };
  return (
    <div
      className={`file-drop${dragging ? ' is-dragging' : ''}`}
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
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
          <strong>{dragging ? 'Отпустите файлы' : multiple ? 'Перетащите файлы сюда' : 'Перетащите файл сюда'}</strong>
          <span className="drop-hint">или нажмите, чтобы выбрать на устройстве</span>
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
  const [modal, setModal] = useState<'help' | 'licenses' | 'install' | null>(null);
  const activeRef = useRef(active);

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
  };

  const addFiles = async (incoming: File[]) => {
    if (!incoming.length || busy) return;
    const targetOperation = activeRef.current;
    const selected = targetOperation === 'merge' || targetOperation === 'images-to-pdf' ? incoming : incoming.slice(0, 1);
    setAdding(true);
    setError(null);
    setResult(null);
    try {
      const additions = await Promise.all(selected.map(async (file): Promise<SelectedFile> => {
        const bytes = await fileToBytes(file);
        let pages: number | undefined;
        if (isPdf(file)) {
          try {
            const { getPdfPageCount } = await import('./lib/pdf');
            pages = await getPdfPageCount(bytes);
          } catch { pages = undefined; }
        }
        return { id: makeId(), file, bytes, pageCount: pages };
      }));
      if (activeRef.current !== targetOperation) return;
      setFiles((current) => {
        const canAppend = targetOperation === 'merge' || targetOperation === 'images-to-pdf';
        return canAppend ? [...current, ...additions] : additions;
      });
    } catch (caught) {
      if (activeRef.current === targetOperation) setError(friendlyError(caught));
    } finally {
      if (activeRef.current === targetOperation) setAdding(false);
    }
  };

  const removeFile = (id: string) => {
    setFiles((current) => current.filter((file) => file.id !== id));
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
    if (!canRun()) return;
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
        const bytes = await compressPdf(files[0].bytes, preset, onProgress);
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
      console.error(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  };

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
          <span className="offline-badge"><span className="status-dot" />100% офлайн</span>
          <button type="button" className="text-button" onClick={() => setModal('help')}>Как это работает</button>
          <button type="button" className="text-button" onClick={() => setModal('licenses')}>Лицензии</button>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow"><Icon name="sparkle" size={15} /> РАБОЧЕЕ ПРОСТРАНСТВО ДЛЯ PDF</span>
            <h1>Документы —<br /><em>без облака.</em></h1>
            <p>Соединяйте, разделяйте, сжимайте и распознавайте PDF прямо на вашем устройстве. Быстро, приватно и без лишних шагов.</p>
            <div className="hero-tags"><span><Icon name="lock" size={15} /> Файлы не покидают устройство</span><span><Icon name="check" size={15} /> Работает без интернета</span></div>
            <div className="hero-actions">
              <InstallAppButton onInstructions={() => setModal('install')} />
              <span className="install-hint">PWA · работает офлайн</span>
            </div>
          </div>
          <div className="hero-card">
            <div className="hero-card-icon"><Icon name="shield" size={32} /></div>
            <span className="hero-card-label">ВАШИ ДОКУМЕНТЫ</span>
            <h2>Остаются у вас</h2>
            <p>Никаких загрузок, серверов и скрытых передач данных.</p>
            <div className="hero-card-footer"><span className="status-dot" /> Локальная обработка</div>
          </div>
        </section>

        <section className="workspace" aria-label="Рабочее пространство PDF">
          <nav className="operation-nav" aria-label="Операции с PDF">
            {operations.map((operation) => (
              <button
                type="button"
                key={operation.id}
                className={`operation-tab${active === operation.id ? ' active' : ''}`}
                onClick={() => changeOperation(operation.id)}
                disabled={busy || adding}
              >
                <span className="tab-icon"><Icon name={operation.icon} size={20} /></span>
                <span>{operation.label}</span>
                {active === operation.id && <span className="tab-active-dot" />}
              </button>
            ))}
          </nav>

          <section className="operation-panel">
            <div className="panel-heading">
              <div><span className="panel-kicker">ОПЕРАЦИЯ</span><h2>{config.title}</h2><p>{config.description}</p></div>
              <span className="panel-icon"><Icon name={config.icon} size={28} /></span>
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

            {busy && <div className="progress-block" role="status"><div className="progress-heading"><span className="spinner" /><strong>{progress.phase || 'Работаем…'}</strong><span>{Math.round(progress.progress * 100)}%</span></div><div className="progress-track"><span style={{ width: `${Math.max(4, Math.min(100, progress.progress * 100))}%` }} /></div>{progress.totalPages && <small>Страница {progress.page} из {progress.totalPages}</small>}</div>}

            {result && !busy && (
              <div className="result-card">
                <span className="result-check"><Icon name="check" size={24} /></span>
                <div className="result-info"><span className="result-kicker">РЕЗУЛЬТАТ ГОТОВ</span><strong title={result.name}>{result.name}</strong><span>{formatBytes(result.bytes.length)}{result.originalSize ? ` · было ${formatBytes(result.originalSize)}` : ''}</span>{result.note && <small>{result.note}</small>}</div>
                <div className="result-actions"><button type="button" className="primary-button small" onClick={() => downloadResult(result)}><Icon name="download" size={17} />Скачать</button>{result.text && <button type="button" className="text-button" onClick={downloadText}>Текст</button>}</div>
                {result.text && <details className="text-preview"><summary>Предпросмотр распознанного текста</summary><pre>{result.text}</pre></details>}
              </div>
            )}

            <div className="panel-footer">
              <span className="local-note"><Icon name="lock" size={15} /> Обработка на устройстве</span>
              <button type="button" className="primary-button" disabled={!canRun()} onClick={() => void runOperation()}>{busy ? <><span className="spinner light" />Выполняем…</> : <><Icon name={active === 'pdf-to-images' ? 'download' : 'arrow'} size={18} />{actionLabel}</>}</button>
            </div>
            {!canRun() && !busy && <p className="run-hint">{active === 'merge' ? 'Выберите минимум два PDF-файла.' : active === 'images-to-pdf' ? 'Выберите хотя бы одно изображение.' : 'Загрузите PDF-файл, чтобы продолжить.'}</p>}
          </section>
        </section>

        <section className="privacy-strip"><div><Icon name="shield" size={25} /></div><div><strong>Приватность по умолчанию</strong><p>Все операции выполняются в браузере. Мы не получаем доступ к вашим файлам.</p></div><span className="privacy-badge">Без сервера</span></section>
      </main>

      <footer><span>Полка PDF · документы остаются на устройстве</span><a href="https://github.com/DISKLAY/Histologi_arm" target="_blank" rel="noreferrer">Открытый код на GitHub <Icon name="arrow" size={14} /></a></footer>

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
      {modal === 'help' && <Modal title="Как работает Полка PDF" onClose={() => setModal(null)}><div className="help-steps"><div><span>1</span><p><strong>Выберите файл</strong>Перетащите документ или изображение в рабочее пространство.</p></div><div><span>2</span><p><strong>Настройте операцию</strong>Выберите режим, качество и нужные страницы.</p></div><div><span>3</span><p><strong>Скачайте результат</strong>Файл будет готов на вашем устройстве, без загрузки на сервер.</p></div></div><p className="modal-note">При первом запуске PWA кэшируются локальные OCR-модели и WASM-компоненты. После этого приложение работает без интернета.</p></Modal>}
      {modal === 'licenses' && <Modal title="Лицензии и исходные материалы" onClose={() => setModal(null)}><div className="license-list"><div><strong>Ghostscript / GhostPDL</strong><p>AGPL-3.0-or-later. Версия WASM: 1.1.0; исходный GhostPDL: коммит <code>2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63</code>.</p><a href={licenseUrl('ghostpdl-LICENSE.txt')} target="_blank" rel="noreferrer">Текст лицензии</a><a href={licenseUrl('ghostpdl-source.md')} target="_blank" rel="noreferrer">Исходный код и сборка</a></div><div><strong>Tesseract.js и языковые модели</strong><p>Apache-2.0 и MIT. Worker, WASM-ядро и модели rus+eng хранятся локально.</p><a href={licenseUrl('tesseract.js-LICENSE.txt')} target="_blank" rel="noreferrer">Лицензия Tesseract.js</a></div><div><strong>PDF.js и pdf-lib</strong><p>Apache-2.0 и MIT соответственно. Полные уведомления доступны в разделе исходных материалов.</p><a href={licenseUrl('pdfjs-dist-LICENSE.txt')} target="_blank" rel="noreferrer">Лицензия PDF.js</a><a href={licenseUrl('pdf-lib-LICENSE.txt')} target="_blank" rel="noreferrer">Лицензия pdf-lib</a></div></div><p className="modal-note">Исходники GhostPDL и сборочные материалы зафиксированы по точному коммиту в <a href={licenseUrl('notices.md')} target="_blank" rel="noreferrer">полных уведомлениях</a>.</p></Modal>}
    </div>
  );
}
