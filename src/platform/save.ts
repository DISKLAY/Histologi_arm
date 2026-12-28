import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Надпись на кнопке сохранения: в браузере — «Скачать», в APK — «Сохранить». */
export function downloadLabel(): string {
  return Capacitor.isNativePlatform() ? 'Сохранить' : 'Скачать';
}

/** Пояснение, куда попадёт файл. Показывается до нажатия кнопки. */
export function deliveryNote(): string {
  return Capacitor.isNativePlatform()
    ? 'По кнопке откроется меню «Поделиться»: выберите «Файлы» или другое приложение.'
    : 'По кнопке файл скачается в папку загрузок браузера (обычно «Загрузки»).';
}

/** Текст статуса после нажатия кнопки. */
export function saveNotice(name: string): string {
  return Capacitor.isNativePlatform()
    ? `Меню «Поделиться» открыто для «${name}».`
    : `Загрузка началась: «${name}». Проверьте папку загрузок.`;
}

/**
 * Сохранение результата. Вызывается только по нажатию кнопки пользователя.
 * В браузере и PWA — скачивание. В APK — запись во временную папку и меню «Поделиться».
 */
export async function saveFile(name: string, bytes: Uint8Array): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: name,
      data: toBase64(bytes),
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({ title: name, files: [written.uri] });
    return;
  }
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
