import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, FileText, ZoomIn, ZoomOut } from 'lucide-react';
import mammoth from 'mammoth';
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    keyIdx += 1;
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx}
          className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] text-zinc-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx} className="font-semibold text-zinc-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={keyIdx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const closeBracket = token.indexOf('](');
      if (closeBracket > 0) {
        const label = token.slice(1, closeBracket);
        const href = token.slice(closeBracket + 2, -1);
        tokens.push(
          <a
            key={keyIdx}
            href={href}
            target="_blank"
            rel="noreferrer noopener"
            className="text-blue-600 underline hover:text-blue-700"
          >
            {label}
          </a>
        );
      } else {
        tokens.push(token);
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function MarkdownPreview({
  content,
  expanded = false,
}: {
  content: string;
  expanded?: boolean;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blockKey += 1;
      blocks.push(
        <pre
          key={blockKey}
          className="overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-800"
        >
          {codeLines.join('\n')}
        </pre>
      );
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blockKey += 1;
      blocks.push(<hr key={blockKey} className="border-zinc-200" />);
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      blockKey += 1;
      if (level === 1) {
        blocks.push(
          <h3 key={blockKey} className="text-sm font-bold text-zinc-900">
            {renderInlineMarkdown(text)}
          </h3>
        );
      } else if (level === 2) {
        blocks.push(
          <h4 key={blockKey} className="text-xs font-bold text-zinc-900">
            {renderInlineMarkdown(text)}
          </h4>
        );
      } else {
        blocks.push(
          <h5 key={blockKey} className="text-xs font-semibold text-zinc-800">
            {renderInlineMarkdown(text)}
          </h5>
        );
      }
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blockKey += 1;
      blocks.push(
        <blockquote
          key={blockKey}
          className="border-l-2 border-zinc-300 pl-3 text-xs italic text-zinc-600"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInlineMarkdown(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const parseRow = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      blockKey += 1;
      blocks.push(
        <div key={blockKey} className="overflow-x-auto rounded-lg border border-zinc-200">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-zinc-200 bg-zinc-50 font-semibold text-zinc-700">
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx} className="px-2.5 py-1.5">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-zinc-700">
                      {renderInlineMarkdown(r[cIdx] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i += 1;
      }
      blockKey += 1;
      blocks.push(
        <ul key={blockKey} className="list-disc space-y-1 pl-4 text-xs text-zinc-700">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blockKey += 1;
      blocks.push(
        <ol key={blockKey} className="list-decimal space-y-1 pl-4 text-xs text-zinc-700">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s|[-*+]\s|\d+\.\s|>|```|-{3,})/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blockKey += 1;
    blocks.push(
      <p key={blockKey} className="text-xs leading-relaxed text-zinc-700">
        {paraLines.map((pl, idx) => (
          <Fragment key={idx}>
            {idx > 0 && ' '}
            {renderInlineMarkdown(pl)}
          </Fragment>
        ))}
      </p>
    );
  }

  if (blocks.length === 0) {
    return (
      <p className="p-3.5 text-xs text-zinc-500">
        Documento vacío. Haz clic en &quot;Editar&quot; para escribir.
      </p>
    );
  }

  return (
    <div className={`${expanded ? 'max-h-[72vh]' : 'max-h-72'} space-y-2.5 overflow-y-auto p-3.5`}>
      {blocks}
    </div>
  );
}

interface ParsedSheet {
  name: string;
  rows: string[][];
  totalRows: number;
  totalCols: number;
}

export function SpreadsheetPreview({
  blob,
  fileName,
  expanded = false,
}: {
  blob: Blob;
  fileName: string;
  expanded?: boolean;
}) {
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setActiveSheetIdx(0);

    blob
      .arrayBuffer()
      .then((buf) => {
        if (cancelled) return;
        const workbook = XLSX.read(buf, { type: 'array' });
        const parsed: ParsedSheet[] = workbook.SheetNames.map((sheetName) => {
          const ws = workbook.Sheets[sheetName];
          const rawRows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(ws, {
            header: 1,
            defval: '',
          });
          const totalRows = rawRows.length;
          const totalCols = rawRows.reduce((max, row) => Math.max(max, row.length), 0);
          const slicedRows = rawRows.slice(0, 150).map((row) => {
            const cols: string[] = [];
            const limitCols = Math.min(25, Math.max(totalCols, 1));
            for (let c = 0; c < limitCols; c += 1) {
              const val = row[c];
              cols.push(val === null || val === undefined ? '' : String(val));
            }
            return cols;
          });
          return { name: sheetName, rows: slicedRows, totalRows, totalCols };
        });
        setSheets(parsed);
      })
      .catch(() => {
        if (!cancelled) {
          setError(`No se pudo generar vista previa tabular para ${fileName}.`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [blob, fileName]);

  if (loading) {
    return (
      <div className="bg-white px-4 py-8 text-center text-xs text-zinc-500">
        Leyendo hoja de cálculo...
      </div>
    );
  }

  if (error || sheets.length === 0) {
    return (
      <div className="bg-white px-4 py-8 text-center text-xs text-zinc-500">
        {error || 'La hoja no contiene datos visibles.'}
      </div>
    );
  }

  const current = sheets[activeSheetIdx] || sheets[0];
  const headerRow = current.rows[0] || [];
  const bodyRows = current.rows.slice(1);

  return (
    <div className="bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {sheets.map((sheet, idx) => (
            <button
              key={sheet.name}
              type="button"
              onClick={() => setActiveSheetIdx(idx)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                idx === activeSheetIdx
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {sheet.name}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] tabular-nums text-zinc-500">
          {current.totalRows} filas × {current.totalCols} col.
        </span>
      </div>

      <div className={`${expanded ? 'max-h-[65vh]' : 'max-h-64'} overflow-auto`}>
        {current.rows.length === 0 ? (
          <p className="p-4 text-center text-xs text-zinc-500">Hoja vacía.</p>
        ) : (
          <table className="w-full border-collapse text-left text-[11px]">
            <thead className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50 font-semibold text-zinc-700">
              <tr>
                <th className="w-8 border-r border-zinc-200 px-2 py-1.5 text-center font-mono text-[10px] text-zinc-400">
                  #
                </th>
                {headerRow.map((cell, cIdx) => (
                  <th
                    key={cIdx}
                    className="max-w-[180px] truncate border-r border-zinc-200 px-2.5 py-1.5 last:border-r-0"
                    title={cell}
                  >
                    {cell || `Col ${cIdx + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-zinc-50/70">
                  <td className="border-r border-zinc-100 px-2 py-1 text-center font-mono text-[10px] tabular-nums text-zinc-400">
                    {rIdx + 2}
                  </td>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="max-w-[180px] truncate border-r border-zinc-100 px-2.5 py-1 text-zinc-700 last:border-r-0"
                      title={cell}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {(current.totalRows > 150 || current.totalCols > 25) && (
        <div className="border-t border-zinc-100 bg-zinc-50 px-3 py-1.5 text-[11px] text-zinc-500">
          Mostrando las primeras 150 filas y 25 columnas para vista rápida.
        </div>
      )}
    </div>
  );
}

// Convert parsed DOM from mammoth safely to React nodes without raw HTML injection
function domNodeToReact(node: ChildNode, key: string | number): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) => domNodeToReact(child, `${key}-${idx}`));

  switch (tag) {
    case 'p':
      return (
        <p key={key} className="text-xs leading-relaxed text-zinc-800">
          {children}
        </p>
      );
    case 'h1':
      return (
        <h2 key={key} className="pt-1 text-base font-bold text-zinc-900">
          {children}
        </h2>
      );
    case 'h2':
      return (
        <h3 key={key} className="pt-1 text-sm font-bold text-zinc-900">
          {children}
        </h3>
      );
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return (
        <h4 key={key} className="pt-0.5 text-xs font-semibold text-zinc-900">
          {children}
        </h4>
      );
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold text-zinc-900">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <span key={key} className="underline">
          {children}
        </span>
      );
    case 's':
    case 'del':
      return (
        <span key={key} className="line-through">
          {children}
        </span>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc space-y-1 pl-5 text-xs text-zinc-800">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal space-y-1 pl-5 text-xs text-zinc-800">
          {children}
        </ol>
      );
    case 'li':
      return <li key={key}>{children}</li>;
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="border-l-2 border-zinc-300 pl-3 text-xs italic text-zinc-600"
        >
          {children}
        </blockquote>
      );
    case 'table':
      return (
        <div key={key} className="overflow-x-auto rounded border border-zinc-200">
          <table className="w-full border-collapse text-left text-[11px]">{children}</table>
        </div>
      );
    case 'thead':
      return (
        <thead key={key} className="border-b border-zinc-200 bg-zinc-50 font-semibold text-zinc-800">
          {children}
        </thead>
      );
    case 'tbody':
      return (
        <tbody key={key} className="divide-y divide-zinc-100">
          {children}
        </tbody>
      );
    case 'tr':
      return <tr key={key}>{children}</tr>;
    case 'th':
      return (
        <th key={key} className="border-r border-zinc-200 px-2.5 py-1.5 last:border-r-0">
          {children}
        </th>
      );
    case 'td':
      return (
        <td key={key} className="border-r border-zinc-100 px-2.5 py-1.5 text-zinc-700 last:border-r-0">
          {children}
        </td>
      );
    case 'br':
      return <br key={key} />;
    case 'hr':
      return <hr key={key} className="border-zinc-200" />;
    case 'a': {
      const href = el.getAttribute('href') || '';
      const safeHref = /^https?:\/\//i.test(href) ? href : undefined;
      if (!safeHref) return <Fragment key={key}>{children}</Fragment>;
      return (
        <a
          key={key}
          href={safeHref}
          target="_blank"
          rel="noreferrer noopener"
          className="text-blue-600 underline hover:text-blue-700"
        >
          {children}
        </a>
      );
    }
    case 'img': {
      const src = el.getAttribute('src') || '';
      if (!/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(src)) return null;
      return (
        <img
          key={key}
          src={src}
          alt={el.getAttribute('alt') || 'Imagen de documento Word'}
          className="my-2 max-h-56 max-w-full rounded border border-zinc-200 object-contain"
        />
      );
    }
    default:
      return <div key={key}>{children}</div>;
  }
}

export function DocxPreview({
  blob,
  fileName,
  expanded = false,
}: {
  blob: Blob;
  fileName: string;
  expanded?: boolean;
}) {
  const [nodes, setNodes] = useState<ReactNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isLegacyDoc = /\.doc$/i.test(fileName) && !/\.docx$/i.test(fileName);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNodes([]);

    if (isLegacyDoc) {
      setLoading(false);
      setError(
        'Formato binario antiguo (.doc). La vista previa visual es compatible con Word (.docx); descárgalo o guárdalo como .docx para verlo aquí.'
      );
      return;
    }

    blob
      .arrayBuffer()
      .then(async (arrayBuffer) => {
        if (cancelled) return;
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (cancelled) return;
        const parser = new DOMParser();
        const doc = parser.parseFromString(result.value || '', 'text/html');
        const rendered = Array.from(doc.body.childNodes).map((n, idx) =>
          domNodeToReact(n, `docx-${idx}`)
        );
        setNodes(rendered);
      })
      .catch(() => {
        if (!cancelled) {
          setError(`No se pudo renderizar el documento Word "${fileName}".`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [blob, fileName, isLegacyDoc]);

  if (loading) {
    return (
      <div className="bg-white px-4 py-10 text-center text-xs text-zinc-500">
        Procesando documento Word...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center bg-white px-5 py-8 text-center">
        <FileText className="h-6 w-6 text-blue-600" />
        <p className="mt-2 max-w-sm text-xs leading-relaxed text-zinc-600">{error}</p>
      </div>
    );
  }

  if (nodes.length === 0) {
    return (
      <div className="bg-white px-4 py-8 text-center text-xs text-zinc-500">
        Documento Word vacío o sin párrafos visibles.
      </div>
    );
  }

  return (
    <div
      className={`${expanded ? 'max-h-[70vh] p-6' : 'max-h-72 p-4'} space-y-2 overflow-y-auto bg-white`}
    >
      {nodes}
    </div>
  );
}

export function PdfCanvasPreview({
  blob,
  fileName,
  expanded = false,
}: {
  blob: Blob;
  fileName: string;
  expanded?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(expanded ? 1.25 : 1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setZoom(expanded ? 1.25 : 1);
  }, [expanded]);

  useEffect(() => {
    let cancelled = false;
    let activeTask: ReturnType<typeof getDocument> | null = null;
    let loadedDoc: PDFDocumentProxy | null = null;

    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setPageNum(1);
    setTotalPages(0);

    blob
      .arrayBuffer()
      .then(async (buf) => {
        if (cancelled) return;
        const data = new Uint8Array(buf);
        activeTask = getDocument({ data });
        const doc = await activeTask.promise;
        if (cancelled) {
          await activeTask.destroy().catch(() => {});
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('password')) {
          setError('Este PDF está protegido con contraseña. Descárgalo para abrirlo.');
        } else {
          setError(`No se pudo cargar la vista previa de "${fileName}".`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (loadedDoc) {
        try {
          void loadedDoc.cleanup();
        } catch {
          // ignore cleanup errors
        }
      }
      if (activeTask) activeTask.destroy().catch(() => {});
    };
  }, [blob, fileName]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    pdfDoc.getPage(pageNum).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const targetWidth = expanded ? 720 : 380;
      const baseScale = targetWidth / baseViewport.width;
      const scale = baseScale * zoom;
      const viewport = page.getViewport({ scale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderTask = page.render({ canvasContext: ctx, viewport, canvas }) as unknown as {
        cancel: () => void;
        promise: Promise<void>;
      };
      renderTask.promise.catch(() => {});
    });

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNum, zoom, expanded]);

  if (loading) {
    return (
      <div className="bg-white px-4 py-12 text-center text-xs text-zinc-500">
        Renderizando PDF...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white px-5 py-8 text-center text-xs text-zinc-600">{error}</div>
    );
  }

  return (
    <div className="bg-zinc-100/70">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            className="rounded p-1 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
            title="Página anterior"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] tabular-nums text-zinc-700">
            Pág. {pageNum} / {totalPages}
          </span>
          <button
            type="button"
            disabled={pageNum >= totalPages}
            onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
            className="rounded p-1 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
            title="Página siguiente"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
            className="rounded p-1 text-zinc-600 hover:bg-zinc-100"
            title="Alejar"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px] tabular-nums text-zinc-600">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
            className="rounded p-1 text-zinc-600 hover:bg-zinc-100"
            title="Acercar"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`${
          expanded ? 'max-h-[70vh]' : 'max-h-72'
        } flex justify-center overflow-auto p-3`}
      >
        <canvas ref={canvasRef} className="rounded border border-zinc-200 bg-white shadow-xs" />
      </div>
    </div>
  );
}
