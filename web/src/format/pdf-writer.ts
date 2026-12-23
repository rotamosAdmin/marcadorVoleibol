// Generador mínimo de PDF (`resumen-y-estadisticas`, D5), sin dependencias: páginas con texto en
// Helvetica (fuente estándar, sin incrustar), rectángulos, líneas, círculos y fotos JPEG. El texto
// queda seleccionable y el archivo pesa pocos KB. Las coordenadas van en puntos desde arriba a la
// izquierda, como en la pantalla; al escribir se pasan a las del PDF, desde abajo.

export type PdfFont = 'regular' | 'bold';

/** Tamaño A4 en puntos. */
export const A4 = { width: 595.28, height: 841.89 } as const;

const BASE_FONTS: Record<PdfFont, string> = { regular: 'Helvetica', bold: 'Helvetica-Bold' };
const FONT_NAMES: Record<PdfFont, string> = { regular: 'F1', bold: 'F2' };

export interface TextOptions {
  readonly font?: PdfFont;
  readonly size: number;
  readonly color?: string;
  /** Alineación respecto a `x`. */
  readonly align?: 'left' | 'center' | 'right';
  /** Texto que no se ve pero se puede buscar y copiar: el texto alternativo de un dibujo. */
  readonly invisible?: boolean;
}

export interface ShapeStyle {
  readonly fill?: string;
  readonly stroke?: string;
  readonly lineWidth?: number;
}

interface PdfImage {
  readonly name: string;
  readonly jpeg: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export class PdfPage {
  readonly #ops: string[] = [];
  readonly #images = new Set<string>();

  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  rect(x: number, y: number, width: number, height: number, style: ShapeStyle): void {
    this.#shape(`${n(x)} ${n(this.height - y - height)} ${n(width)} ${n(height)} re`, style);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: string, lineWidth = 1): void {
    this.#shape(`${n(x1)} ${n(this.height - y1)} m ${n(x2)} ${n(this.height - y2)} l`, { stroke: color, lineWidth });
  }

  circle(cx: number, cy: number, radius: number, style: ShapeStyle): void {
    // Cuatro curvas de Bézier, una por cuadrante.
    const k = radius * 0.5523;
    const y = this.height - cy;
    const r = radius;
    const path = [
      `${n(cx + r)} ${n(y)} m`,
      `${n(cx + r)} ${n(y + k)} ${n(cx + k)} ${n(y + r)} ${n(cx)} ${n(y + r)} c`,
      `${n(cx - k)} ${n(y + r)} ${n(cx - r)} ${n(y + k)} ${n(cx - r)} ${n(y)} c`,
      `${n(cx - r)} ${n(y - k)} ${n(cx - k)} ${n(y - r)} ${n(cx)} ${n(y - r)} c`,
      `${n(cx + k)} ${n(y - r)} ${n(cx + r)} ${n(y - k)} ${n(cx + r)} ${n(y)} c h`,
    ].join(' ');
    this.#shape(path, style);
  }

  /** Una línea quebrada abierta: las agujas de un reloj, por ejemplo. */
  polyline(points: readonly (readonly [number, number])[], color: string, lineWidth = 1): void {
    const path = points
      .map(([x, y], index) => `${n(x)} ${n(this.height - y)} ${index === 0 ? 'm' : 'l'}`)
      .join(' ');
    this.#ops.push(`q 1 J 1 j ${rgb(color)} RG ${n(lineWidth)} w ${path} S Q`);
  }

  /** Texto en una línea; `y` es la línea base. */
  text(text: string, x: number, y: number, { font = 'regular', size, color = '#000000', align = 'left', invisible }: TextOptions): void {
    const width = textWidth(text, size, font);
    const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    // El modo de pintar el texto no se reinicia con BT: se fija siempre.
    const mode = invisible ? 3 : 0;
    this.#ops.push(
      `BT ${mode} Tr /${FONT_NAMES[font]} ${n(size)} Tf ${rgb(color)} rg ${n(left)} ${n(this.height - y)} Td (${pdfString(text)}) Tj ET`,
    );
  }

  image(name: string, x: number, y: number, width: number, height: number): void {
    this.#images.add(name);
    this.#ops.push(`q ${n(width)} 0 0 ${n(height)} ${n(x)} ${n(this.height - y - height)} cm /${name} Do Q`);
  }

  get content(): string {
    return this.#ops.join('\n');
  }

  get images(): ReadonlySet<string> {
    return this.#images;
  }

  #shape(path: string, { fill, stroke, lineWidth = 1 }: ShapeStyle): void {
    if (!fill && !stroke) return;
    const paint = fill && stroke ? 'B' : fill ? 'f' : 'S';
    const colors = [fill ? `${rgb(fill)} rg` : '', stroke ? `${rgb(stroke)} RG ${n(lineWidth)} w` : '']
      .filter(Boolean)
      .join(' ');
    this.#ops.push(`q ${colors} ${path} ${paint} Q`);
  }
}

export class PdfDocument {
  readonly #pages: PdfPage[] = [];
  readonly #images: PdfImage[] = [];

  constructor(readonly title: string) {}

  get pages(): readonly PdfPage[] {
    return this.#pages;
  }

  addPage(width: number = A4.width, height: number = A4.height): PdfPage {
    const page = new PdfPage(width, height);
    this.#pages.push(page);
    return page;
  }

  /** Una foto JPEG en RGB; devuelve el nombre con el que se dibuja con `PdfPage.image`. */
  addJpeg(jpeg: Uint8Array, width: number, height: number): string {
    const name = `Im${this.#images.length + 1}`;
    this.#images.push({ name, jpeg, width, height });
    return name;
  }

  toBytes(): Uint8Array<ArrayBuffer> {
    // Números de objeto: 1 catálogo, 2 páginas, 3 y 4 fuentes, 5 datos, luego fotos y, por página,
    // la página y su contenido.
    const imageIds = new Map(this.#images.map((image, index) => [image.name, 6 + index]));
    const firstPage = 6 + this.#images.length;
    const pageId = (index: number) => firstPage + index * 2;

    const objects: (string | Uint8Array)[][] = [];
    objects[1] = ['<< /Type /Catalog /Pages 2 0 R >>'];
    objects[2] = [`<< /Type /Pages /Kids [${this.#pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] /Count ${this.#pages.length} >>`];
    objects[3] = [fontObject('regular')];
    objects[4] = [fontObject('bold')];
    objects[5] = [`<< /Title (${pdfString(this.title)}) /Producer (Marcador Rotamos) >>`];
    for (const image of this.#images) {
      objects[imageIds.get(image.name)!] = [
        `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.length} >>\nstream\n`,
        image.jpeg,
        '\nendstream',
      ];
    }
    this.#pages.forEach((page, index) => {
      const xObjects = [...page.images].map((name) => `/${name} ${imageIds.get(name)} 0 R`).join(' ');
      const resources = `<< /Font << /F1 3 0 R /F2 4 0 R >>${xObjects ? ` /XObject << ${xObjects} >>` : ''} >>`;
      objects[pageId(index)] = [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(page.width)} ${n(page.height)}] /Resources ${resources} /Contents ${pageId(index) + 1} 0 R >>`,
      ];
      const content = latin1(page.content);
      objects[pageId(index) + 1] = [`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream'];
    });

    const chunks: Uint8Array[] = [];
    let length = 0;
    const write = (part: string | Uint8Array) => {
      const bytes = typeof part === 'string' ? latin1(part) : part;
      chunks.push(bytes);
      length += bytes.length;
    };
    // La segunda línea, con bytes altos, avisa de que el archivo es binario.
    write('%PDF-1.4\n%âãÏÓ\n');
    const offsets: number[] = [];
    for (let id = 1; id < objects.length; id++) {
      offsets[id] = length;
      write(`${id} 0 obj\n`);
      objects[id]!.forEach(write);
      write('\nendobj\n');
    }
    const xref = length;
    write(`xref\n0 ${objects.length}\n0000000000 65535 f \n`);
    for (let id = 1; id < objects.length; id++) write(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    write(`trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  }
}

/** Anchura del texto en puntos, con las métricas de Helvetica. */
export function textWidth(text: string, size: number, font: PdfFont = 'regular'): number {
  const widths = font === 'bold' ? BOLD_WIDTHS : REGULAR_WIDTHS;
  let total = 0;
  for (const char of toWinAnsi(text)) {
    const code = char.charCodeAt(0);
    total += code >= 32 && code <= 126 ? widths[code - 32]! : (EXTRA_WIDTHS[code] ?? 556);
  }
  return (total * size) / 1000;
}

/** El texto más largo que cabe en `maxWidth`, con «…» si se corta. */
export function fitText(text: string, maxWidth: number, size: number, font: PdfFont = 'regular'): string {
  if (textWidth(text, size, font) <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 0 && textWidth(`${chars.join('').trimEnd()}…`, size, font) > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Cada carácter, en WinAnsi; el que no está, «?». Las letras compuestas se juntan antes. */
export function toWinAnsi(text: string): string {
  let result = '';
  for (const char of text.normalize('NFC')) {
    const code = char.codePointAt(0)!;
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) result += char;
    else if (WIN_ANSI_EXTRA.has(code)) result += String.fromCharCode(WIN_ANSI_EXTRA.get(code)!);
    else result += '?';
  }
  return result;
}

function pdfString(text: string): string {
  return toWinAnsi(text).replace(/[\\()]/g, (char) => `\\${char}`);
}

function fontObject(font: PdfFont): string {
  return `<< /Type /Font /Subtype /Type1 /BaseFont /${BASE_FONTS[font]} /Encoding /WinAnsiEncoding >>`;
}

/** Números cortos: hasta dos decimales, sin ceros de sobra. */
function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** `#rrggbb` a los tres componentes del PDF, de 0 a 1. */
function rgb(color: string): string {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!match) return '0 0 0';
  return [match[1], match[2], match[3]].map((part) => n(parseInt(part!, 16) / 255)).join(' ');
}

function latin1(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}

/** Los caracteres de WinAnsi entre 0x80 y 0x9F, que no coinciden con Latin-1. */
const WIN_ANSI_EXTRA = new Map<number, number>([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85], [0x2020, 0x86],
  [0x2021, 0x87], [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c],
  [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92], [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95],
  [0x2013, 0x96], [0x2014, 0x97], [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b],
  [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f],
]);

// Anchuras de Helvetica (AFM de Adobe), en milésimas, de la 32 a la 126.
const REGULAR_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
  556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
  260, 334, 584,
];
const BOLD_WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611,
  556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389,
  280, 389, 584,
];
/** Fuera de ASCII, solo las que se usan en los textos fijos; el resto se aproxima a 556. */
const EXTRA_WIDTHS: Record<number, number> = { 0x85: 1000, 0x96: 556, 0x97: 1000, 0xb7: 278, 0xa0: 278 };
