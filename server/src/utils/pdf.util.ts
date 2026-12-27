/**
 * Lightweight, zero-dependency PDF 1.4 generator for structured documents
 * (semester marksheets, fee payment receipts, and digital ID cards).
 */

export interface PdfTableColumn {
  header: string;
  width: number;
  align?: 'left' | 'right' | 'center';
}

export interface PdfDocumentOptions {
  title: string;
  subtitle?: string;
  institution?: string;
  badge?: string;
  metadata?: Array<{ label: string; value: string }>;
  table?: {
    columns: PdfTableColumn[];
    rows: string[][];
  };
  summaryLines?: Array<{ label: string; value: string; highlight?: boolean }>;
  footerNote?: string;
}

function escapePdfText(input: string): string {
  // Replace non-ASCII characters with safe ASCII equivalents for standard Type1 Helvetica
  const ascii = input
    .replace(/₹/g, 'INR ')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return text.slice(0, maxChars);
  return `${text.slice(0, maxChars - 3)}...`;
}

export function generateSimplePdf(options: PdfDocumentOptions): Buffer {
  const pageWidth = 595.28; // A4 width in pt
  const pageHeight = 841.89; // A4 height in pt
  const marginX = 44;
  const contentWidth = pageWidth - marginX * 2;

  const commands: string[] = [];
  let y = pageHeight - 44;

  const drawRect = (
    x: number,
    rectY: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number],
  ) => {
    commands.push('q');
    if (fillRgb) {
      commands.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg`);
    }
    if (strokeRgb) {
      commands.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG`);
      commands.push('0.75 w');
    }
    commands.push(`${x.toFixed(2)} ${rectY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
    if (fillRgb && strokeRgb) {
      commands.push('B');
    } else if (fillRgb) {
      commands.push('f');
    } else if (strokeRgb) {
      commands.push('S');
    }
    commands.push('Q');
  };

  const drawText = (
    text: string,
    x: number,
    textY: number,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.1, 0.14, 0.22],
  ) => {
    const font = bold ? '/F2' : '/F1';
    commands.push('BT');
    commands.push(`${font} ${size} Tf`);
    commands.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg`);
    commands.push(`1 0 0 1 ${x.toFixed(2)} ${textY.toFixed(2)} Tm`);
    commands.push(`(${escapePdfText(text)}) Tj`);
    commands.push('ET');
  };

  // Header Banner
  const headerHeight = 68;
  drawRect(marginX, y - headerHeight, contentWidth, headerHeight, [0.31, 0.27, 0.9]);
  drawText(
    options.institution || 'CAMPUSLY UNIVERSITY',
    marginX + 16,
    y - 24,
    10,
    true,
    [0.85, 0.87, 1],
  );
  drawText(options.title, marginX + 16, y - 44, 16, true, [1, 1, 1]);
  if (options.subtitle) {
    drawText(options.subtitle, marginX + 16, y - 59, 9.5, false, [0.9, 0.92, 1]);
  }
  if (options.badge) {
    const badgeW = Math.max(76, options.badge.length * 6.5 + 16);
    drawRect(marginX + contentWidth - badgeW - 14, y - 44, badgeW, 22, [1, 1, 1]);
    drawText(
      options.badge,
      marginX + contentWidth - badgeW - 6,
      y - 36.5,
      9,
      true,
      [0.31, 0.27, 0.9],
    );
  }

  y -= headerHeight + 18;

  // Metadata 2-column grid
  if (options.metadata && options.metadata.length > 0) {
    const rowsCount = Math.ceil(options.metadata.length / 2);
    const boxHeight = rowsCount * 22 + 16;
    drawRect(
      marginX,
      y - boxHeight,
      contentWidth,
      boxHeight,
      [0.97, 0.98, 0.99],
      [0.88, 0.91, 0.94],
    );

    const colWidth = contentWidth / 2;
    options.metadata.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cellX = marginX + 14 + col * colWidth;
      const cellY = y - 20 - row * 22;
      drawText(`${item.label}:`, cellX, cellY, 9, true, [0.39, 0.45, 0.55]);
      drawText(truncateText(item.value, 32), cellX + 95, cellY, 9.5, false, [0.08, 0.11, 0.18]);
    });

    y -= boxHeight + 18;
  }

  // Table
  if (options.table && options.table.columns.length > 0) {
    const { columns, rows } = options.table;
    const totalColW = columns.reduce((acc, c) => acc + c.width, 0);
    const scaledWidths = columns.map((c) => (c.width / totalColW) * contentWidth);

    const headerH = 24;
    drawRect(marginX, y - headerH, contentWidth, headerH, [0.94, 0.95, 0.98], [0.82, 0.85, 0.9]);
    let curX = marginX;
    columns.forEach((col, i) => {
      drawText(col.header, curX + 6, y - 15.5, 8.5, true, [0.2, 0.25, 0.35]);
      curX += scaledWidths[i];
    });
    y -= headerH;

    const rowH = 22;
    const maxRows = Math.min(rows.length, Math.max(1, Math.floor((y - 140) / rowH)));
    for (let r = 0; r < maxRows; r++) {
      const row = rows[r];
      const bg: [number, number, number] | undefined =
        r % 2 === 1 ? [0.985, 0.988, 0.995] : undefined;
      drawRect(marginX, y - rowH, contentWidth, rowH, bg, [0.9, 0.92, 0.95]);
      curX = marginX;
      columns.forEach((col, i) => {
        const cellVal = row[i] ?? '';
        const maxChars = Math.max(4, Math.floor((scaledWidths[i] - 10) / 5.2));
        drawText(
          truncateText(cellVal, maxChars),
          curX + 6,
          y - 14.5,
          8.5,
          false,
          [0.12, 0.16, 0.24],
        );
        curX += scaledWidths[i];
      });
      y -= rowH;
    }

    y -= 16;
  }

  // Summary block
  if (options.summaryLines && options.summaryLines.length > 0) {
    const boxW = 240;
    const boxX = marginX + contentWidth - boxW;
    const boxH = options.summaryLines.length * 20 + 16;
    drawRect(boxX, y - boxH, boxW, boxH, [0.96, 0.97, 1], [0.78, 0.82, 0.96]);

    options.summaryLines.forEach((line, idx) => {
      const lineY = y - 20 - idx * 20;
      const color: [number, number, number] = line.highlight
        ? [0.25, 0.22, 0.78]
        : [0.15, 0.2, 0.3];
      drawText(line.label, boxX + 12, lineY, line.highlight ? 10 : 9, true, color);
      drawText(
        line.value,
        boxX + 135,
        lineY,
        line.highlight ? 10.5 : 9.5,
        Boolean(line.highlight),
        color,
      );
    });

    y -= boxH + 16;
  }

  // Footer
  const footerY = 42;
  drawRect(marginX, footerY + 14, contentWidth, 0.75, [0.85, 0.88, 0.92]);
  drawText(
    options.footerNote ||
      `Generated electronically by Campusly on ${new Date().toISOString().slice(0, 10)}`,
    marginX,
    footerY,
    8,
    false,
    [0.45, 0.5, 0.58],
  );

  const streamContent = commands.join('\n');
  const streamByteLength = Buffer.byteLength(streamContent, 'utf8');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const offsets: number[] = [];
  let body = '';
  let currentOffset = Buffer.byteLength(header, 'utf8');

  for (const obj of objects) {
    offsets.push(currentOffset);
    body += obj;
    currentOffset += Buffer.byteLength(obj, 'utf8');
  }

  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(header + body + xref + trailer, 'utf8');
}
