import {
  File as FileIcon,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Presentation,
  Terminal,
} from 'lucide-react';
import { detectFileType, type FileCategory } from '../utils/fileTypes';

interface FileTypeBadgeProps {
  fileName: string;
  mimeType?: string;
  size?: 'sm' | 'md';
}

function renderCategoryIcon(category: FileCategory, iconClass: string) {
  switch (category) {
    case 'excel':
      return <FileSpreadsheet className={iconClass} />;
    case 'word':
    case 'pdf':
    case 'text':
      return <FileText className={iconClass} />;
    case 'powerpoint':
      return <Presentation className={iconClass} />;
    case 'executable':
      return <Terminal className={iconClass} />;
    case 'image':
      return <ImageIcon className={iconClass} />;
    case 'video':
      return <Film className={iconClass} />;
    case 'audio':
      return <Music className={iconClass} />;
    case 'archive':
      return <FileArchive className={iconClass} />;
    case 'code':
      return <FileCode2 className={iconClass} />;
    default:
      return <FileIcon className={iconClass} />;
  }
}

export function FileTypeBadge({ fileName, mimeType = '', size = 'md' }: FileTypeBadgeProps) {
  const detected = detectFileType(fileName, mimeType);
  const iconClass = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const boxClass =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : 'h-9 w-9 rounded-lg';

  return (
    <div
      className={`${detected.cssClass} ${boxClass} flex shrink-0 flex-col items-center justify-center border`}
      style={{
        backgroundColor: 'var(--ft-bg)',
        borderColor: 'var(--ft-bd)',
        color: 'var(--ft-fg)',
      }}
      title={`${detected.label} (.${detected.extension.toLowerCase()})`}
    >
      {renderCategoryIcon(detected.category, iconClass)}
      <span className="mt-0.5 font-mono text-[8px] font-semibold leading-none tracking-tight">
        {detected.extension.slice(0, 4)}
      </span>
    </div>
  );
}
