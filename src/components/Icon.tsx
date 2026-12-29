import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'merge'
  | 'split'
  | 'compress'
  | 'ocr'
  | 'image'
  | 'pdf'
  | 'upload'
  | 'download'
  | 'shield'
  | 'check'
  | 'trash'
  | 'up'
  | 'down'
  | 'info'
  | 'close'
  | 'lock'
  | 'file'
  | 'zip'
  | 'arrow'
  | 'sparkle';

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 20, ...props }: IconProps) {
  const paths: Record<IconName, ReactNode> = {
    merge: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v5h5M3 8h5M3 16h5M5 6l-2 2 2 2M5 14l-2 2 2 2" /></>,
    split: <><path d="M8 3h8v18H8zM11 7h2M11 11h2M11 15h2" /><path d="m3 7 4 4m0-4L3 11M17 13l4 4m0-4-4 4" /></>,
    compress: <><path d="M4 7h16M4 17h16M8 4l-4 3 4 3M16 14l4 3-4 3" /><path d="M12 7v10" /></>,
    ocr: <><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" /><path d="M8 9h8M8 13h5M8 17h7" /></>,
    image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8" cy="9" r="1.5" /><path d="m4 17 5-5 4 4 3-3 5 5" /></>,
    pdf: <><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v5h5M9 12h6M9 16h6" /></>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5" /><path d="M4 15v5h16v-5" /></>,
    download: <><path d="M12 4v12m-5-5 5 5 5-5" /><path d="M4 16v4h16v-4" /></>,
    shield: <><path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6z" /><path d="m8 12 3 3 5-6" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    trash: <><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6" /></>,
    up: <path d="m6 14 6-6 6 6" />,
    down: <path d="m6 10 6 6 6-6" />,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
    file: <><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v5h5" /></>,
    zip: <><path d="M6 2h12v20H6zM12 2v4M10 6h4M10 10h4M10 14h4M10 18h4" /></>,
    arrow: <><path d="M4 12h16m-6-6 6 6-6 6" /></>,
    sparkle: <><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z" /><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z" /></>,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
