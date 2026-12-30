/**
 * The name and the description of a dashboard, read from its own file
 * (openspec `admin-dashboards`, "A dashboard is one HTML file stored as
 * data"): the name is the text of `<title>`, the description is the content of
 * `<meta name="description">`. So nothing is sent next to the file, and a
 * rename is a push.
 *
 * Pure, and with no HTML parser: the file is never changed and never trusted,
 * it is only read for these two texts. The parts of a page where a `<title>`
 * is not the title of the page (a comment, a script, a style, an inline SVG)
 * are skipped first.
 */

export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 500;

export type DashboardHead = { ok: true; name: string; description: string | null } | { ok: false; code: 'no_title' };

const NAMED_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** The text of an attribute or of a title, with its HTML entities decoded. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? whole;
  });
}

/** One line of text: entities decoded, every run of white space one space, no space at the ends. */
function oneLine(text: string): string {
  return decodeEntities(text).replace(/\s+/g, ' ').trim();
}

/** The page without the parts whose content is not the head of the page. */
function withoutForeignParts(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<svg\b[\s\S]*?<\/svg\s*>/gi, '');
}

/** The value of one attribute of a tag (`name="x"`, `name='x'` or `name=x`), or null. */
function attribute(tag: string, name: string): string | null {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
  return found ? (found[1] ?? found[2] ?? found[3] ?? '') : null;
}

export function readDashboardHead(html: string): DashboardHead {
  const page = withoutForeignParts(html);
  const title = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(page);
  const name = title ? oneLine(title[1]!) : '';
  if (name === '' || name.length > MAX_TITLE_LENGTH) return { ok: false, code: 'no_title' };

  let description: string | null = null;
  for (const meta of page.matchAll(/<meta\b[^>]*>/gi)) {
    if (attribute(meta[0], 'name')?.toLowerCase() !== 'description') continue;
    const content = oneLine(attribute(meta[0], 'content') ?? '');
    description = content === '' ? null : content.slice(0, MAX_DESCRIPTION_LENGTH);
    break;
  }
  return { ok: true, name, description };
}
