import type { GroupedVod, GroupedVodVariant, VodItem } from '../types/media';

const TAG_PATTERNS: { regex: RegExp; label: string }[] = [
  { regex: /\b4k\b|\buhd\b|\b2160p\b/i, label: '4K UHD' },
  { regex: /\bfhd\b|\b1080p\b|\bfull\s*hd\b/i, label: 'Full HD' },
  { regex: /\bhd\b|\b720p\b/i, label: 'HD' },
  { regex: /\bsd\b|\b480p\b/i, label: 'SD' },
  { regex: /\[l\]|\(l\)|\bleg\b|\blegendado\b|\bsub\b/i, label: 'Legendado' },
  { regex: /\[d\]|\(d\)|\bdub\b|\bdublado\b/i, label: 'Dublado' },
  { regex: /\bdual\b/i, label: 'Dual Áudio' },
  { regex: /\bh265\b|\bhevc\b/i, label: 'H.265' },
  { regex: /\bhdr\b/i, label: 'HDR' },
  { regex: /\bcam\b|\bhdcam\b|\bts\b/i, label: 'CAM' },
];

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractYear(name: string): string | undefined {
  const match = name.match(/\((19\d{2}|20\d{2})\)|\b(19\d{2}|20\d{2})\b/);
  return match ? match[1] || match[2] : undefined;
}

export function extractTags(name: string): string[] {
  const tags: string[] = [];
  for (const p of TAG_PATTERNS) {
    if (p.regex.test(name)) {
      if (!tags.includes(p.label)) tags.push(p.label);
    }
  }
  return tags;
}

export function cleanMediaTitle(rawName: string): string {
  let s = rawName;
  // Remove bracketed/parenthesized quality/language tags
  s = s.replace(/\[(4k|uhd|fhd|hd|sd|l|leg|dub|dual|h265|hevc|hdr|cam|2160p|1080p|720p|legendado|dublado)\]/gi, ' ');
  s = s.replace(/\((4k|uhd|fhd|hd|sd|l|leg|dub|dual|h265|hevc|hdr|cam|legendado|dublado)\)/gi, ' ');
  // Remove trailing year in parens
  s = s.replace(/\((19\d{2}|20\d{2})\)/g, ' ');
  // Remove standalone quality/language tokens at end or separated by pipes/dashes
  s = s.replace(/[\|\-–]\s*(4k|uhd|fhd|hd|sd|leg|dub|dual|h265|hevc|hdr|legendado|dublado)\b/gi, ' ');
  s = s.replace(/\b(4k|uhd|fhd|2160p|1080p|720p|h265|hevc|hdcam)\b/gi, ' ');
  // Remove quotes around title
  s = s.replace(/^["""']|["""']$/g, '');
  return s.replace(/\s+/g, ' ').trim() || rawName;
}

export function groupVodItems(items: VodItem[], enableGrouping: boolean): GroupedVod[] {
  if (!enableGrouping) {
    return items.map((item) => {
      const tags = extractTags(item.name);
      return {
        groupKey: item.id,
        cleanTitle: item.name,
        year: item.year || extractYear(item.name),
        poster: item.poster,
        backdrop: item.backdrop,
        rating: item.rating,
        plot: item.plot,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        variants: [
          {
            item,
            label: tags.length > 0 ? tags.join(' · ') : 'Padrão',
            tags,
          },
        ],
      };
    });
  }

  const map = new Map<string, GroupedVod>();

  for (const item of items) {
    const cleanTitle = cleanMediaTitle(item.name);
    const year = item.year || extractYear(item.name);
    const key = `${normalizeText(cleanTitle)}__${year || ''}`;
    const tags = extractTags(item.name);
    const variant: GroupedVodVariant = {
      item,
      label: tags.length > 0 ? tags.join(' · ') : 'Padrão',
      tags,
    };

    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        groupKey: key,
        cleanTitle,
        year,
        poster: item.poster,
        backdrop: item.backdrop,
        rating: item.rating,
        plot: item.plot,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        variants: [variant],
      });
    } else {
      existing.variants.push(variant);
      if (!existing.poster && item.poster) existing.poster = item.poster;
      if (!existing.backdrop && item.backdrop) existing.backdrop = item.backdrop;
      if (!existing.rating && item.rating) existing.rating = item.rating;
      if (!existing.plot && item.plot) existing.plot = item.plot;
    }
  }

  return Array.from(map.values());
}

/**
 * Accent-insensitive, token-friendly search with light typo tolerance
 */
export function smartMatch(target: string, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const t = normalizeText(target);
  if (t.includes(q)) return true;

  const tokens = q.split(' ').filter(Boolean);
  if (tokens.length > 1 && tokens.every((tok) => t.includes(tok))) {
    return true;
  }

  // Light fuzzy tolerance for single typos when token length >= 4
  const targetWords = t.split(' ');
  return tokens.every((tok) => {
    if (t.includes(tok)) return true;
    if (tok.length < 4) return false;
    return targetWords.some((word) => {
      if (Math.abs(word.length - tok.length) > 1) return false;
      let diffs = 0;
      const maxLen = Math.max(word.length, tok.length);
      for (let i = 0; i < maxLen; i++) {
        if (word[i] !== tok[i]) diffs++;
        if (diffs > 1) return false;
      }
      return diffs <= 1;
    });
  });
}
