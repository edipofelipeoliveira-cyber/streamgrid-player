import type {
  GroupedLiveChannel,
  GroupedLiveVariant,
  GroupedVod,
  GroupedVodVariant,
  LiveChannel,
  SeriesItem,
  SeriesVariant,
  VodItem,
} from '../types/media';

const TAG_PATTERNS: { regex: RegExp; label: string; priority: number }[] = [
  { regex: /\b4k\b|\buhd\b|\b2160p\b/i, label: '4K', priority: 10 },
  { regex: /\bfhd\b|\b1080p\b|\bfull\s*hd\b/i, label: 'FHD', priority: 20 },
  { regex: /\bhd\b|\b720p\b/i, label: 'HD', priority: 30 },
  { regex: /\bsd\b|\b480p\b/i, label: 'SD', priority: 40 },
  { regex: /\bh265\b|\bhevc\b/i, label: 'H.265', priority: 25 },
  { regex: /\bhdr\b/i, label: 'HDR', priority: 15 },
  { regex: /\[l\]|\(l\)|\bleg\b|\blegendado\b|\bsub\b/i, label: 'Legendado', priority: 35 },
  { regex: /\[d\]|\(d\)|\bdub\b|\bdublado\b/i, label: 'Dublado', priority: 32 },
  { regex: /\bdual\b/i, label: 'Dual', priority: 31 },
  { regex: /\balt\b|\bbackup\b|\bbkp\b|\bop[çc][ãa]o\s*\d*/i, label: 'Alt', priority: 50 },
  { regex: /[¹²³⁴]|\[\s*2\s*\]|\(\s*2\s*\)/, label: 'Sinal 2', priority: 55 },
  { regex: /\bcam\b|\bhdcam\b/i, label: 'CAM', priority: 90 },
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

function getTagPriority(name: string): number {
  let best = 60;
  for (const p of TAG_PATTERNS) {
    if (p.regex.test(name) && p.priority < best) {
      best = p.priority;
    }
  }
  return best;
}

export function cleanMediaTitle(rawName: string): string {
  let s = rawName;
  s = s.replace(/\[(4k|uhd|fhd|hd|sd|l|leg|dub|dual|h265|hevc|hdr|cam|2160p|1080p|720p|legendado|dublado|alt|backup|bkp)\]/gi, ' ');
  s = s.replace(/\((4k|uhd|fhd|hd|sd|l|leg|dub|dual|h265|hevc|hdr|cam|legendado|dublado|alt|backup|bkp)\)/gi, ' ');
  s = s.replace(/\((19\d{2}|20\d{2})\)/g, ' ');
  s = s.replace(/[\|\-–]\s*(4k|uhd|fhd|hd|sd|leg|dub|dual|h265|hevc|hdr|legendado|dublado)\b/gi, ' ');
  s = s.replace(/\b(4k|uhd|fhd|2160p|1080p|720p|h265|hevc|hdcam)\b/gi, ' ');
  s = s.replace(/^["""']|["""']$/g, '');
  return s.replace(/\s+/g, ' ').trim() || rawName;
}

/**
 * Cleans live TV channel names by stripping quality, codec, backup, and superscript markers
 * e.g., "Globo SP FHD H265 ²" -> "Globo SP"
 */
export function cleanChannelName(rawName: string): string {
  let s = rawName;
  // Remove superscript digits (¹, ², ³, ⁴)
  s = s.replace(/[¹²³⁴]/g, ' ');
  // Remove bracketed/parenthesized quality/language/backup tags
  s = s.replace(
    /[\[\(]\s*(4k|uhd|fhd|full\s*hd|hd|sd|h\.?265|hevc|hdr|l|leg|dub|dual|alt\d*|backup\d*|bkp\d*|op[çc][ãa]o\s*\d*|sinal\s*\d*|\d)\s*[\]\)]/gi,
    ' '
  );
  // Remove trailing/separated quality & backup tokens
  s = s.replace(
    /(?:\s*[\|\-–:/]\s*|\s+)(4k|uhd|fhd|full\s*hd|hd|sd|h\.?265|hevc|hdr|2160p|1080p|720p|480p|alt\d*|backup\d*|bkp\d*|leg|legendado|dub|dublado|dual|op[çc][ãa]o\s*\d*)\b/gi,
    ' '
  );
  // Remove leading quality prefix like "FHD | Canal X" or "4K - Canal X"
  s = s.replace(/^(4k|uhd|fhd|hd|sd|h\.?265)\s*[\|\-–:]\s*/i, '');
  // Clean leftover trailing separators
  s = s.replace(/[\|\-–:]+\s*$/, '');
  return s.replace(/\s+/g, ' ').trim() || rawName;
}

export function groupLiveChannels(
  channels: LiveChannel[],
  enableGrouping: boolean
): GroupedLiveChannel[] {
  if (!enableGrouping) {
    return channels.map((ch) => {
      const tags = extractTags(ch.name);
      return {
        groupKey: ch.id,
        cleanName: ch.name,
        num: ch.num,
        logo: ch.logo,
        categoryId: ch.categoryId,
        categoryName: ch.categoryName,
        epgChannelId: ch.epgChannelId,
        variants: [
          {
            channel: ch,
            label: tags.length > 0 ? tags.join(' · ') : ch.quality || 'Padrão',
            tags,
            priority: getTagPriority(ch.name),
          },
        ],
      };
    });
  }

  const map = new Map<string, GroupedLiveChannel>();

  for (const ch of channels) {
    const cleanName = cleanChannelName(ch.name);
    // Group within the same category so distinct regional groups stay cleanly organized
    const key = `${ch.categoryId}::${normalizeText(cleanName)}`;
    const tags = extractTags(ch.name);
    const priority = getTagPriority(ch.name);

    const existing = map.get(key);
    if (!existing) {
      const baseLabel = tags.length > 0 ? tags.join(' ') : ch.quality || 'Padrão';
      map.set(key, {
        groupKey: key,
        cleanName,
        num: ch.num,
        logo: ch.logo,
        categoryId: ch.categoryId,
        categoryName: ch.categoryName,
        epgChannelId: ch.epgChannelId,
        variants: [
          {
            channel: ch,
            label: baseLabel,
            tags,
            priority,
          },
        ],
      });
    } else {
      let label = tags.length > 0 ? tags.join(' ') : ch.quality || `Sinal ${existing.variants.length + 1}`;
      // Disambiguate identical labels inside the same channel group (e.g. FHD, FHD 2)
      const sameLabelCount = existing.variants.filter((v) => v.label === label || v.label.startsWith(`${label} `)).length;
      if (sameLabelCount > 0) {
        label = `${label} #${sameLabelCount + 1}`;
      }
      existing.variants.push({
        channel: ch,
        label,
        tags,
        priority,
      });
      if (!existing.logo && ch.logo) existing.logo = ch.logo;
      if (!existing.epgChannelId && ch.epgChannelId) existing.epgChannelId = ch.epgChannelId;
    }
  }

  // Sort variants inside each group so best/most reliable quality appears first (FHD -> HD -> 4K -> H265 -> SD -> Alt)
  const result = Array.from(map.values());
  for (const g of result) {
    if (g.variants.length > 1) {
      g.variants.sort((a, b) => a.priority - b.priority);
    }
  }
  return result;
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
 * Deduplicates series that appear multiple times with language/quality tags
 * (e.g., "Dragon Ball Super: Beerus" + "Dragon Ball Super: Beerus [L]" -> single clean card with selectable variants).
 */
export function groupSeriesItems(items: SeriesItem[], enableGrouping: boolean): SeriesItem[] {
  if (!enableGrouping) {
    return items;
  }

  const map = new Map<string, { primary: SeriesItem; variants: SeriesVariant[]; priorities: number[] }>();

  for (const item of items) {
    const cleanTitle = cleanMediaTitle(item.name);
    const key = normalizeText(cleanTitle);
    const tags = extractTags(item.name);
    const label = tags.length > 0 ? tags.join(' · ') : 'Padrão';
    const isSubtitled = tags.includes('Legendado');
    // Prefer standard/dubbed/4K versions before subtitled [L] variants
    const priority = isSubtitled ? 70 : tags.length === 0 ? 15 : getTagPriority(item.name);

    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        primary: {
          ...item,
          name: cleanTitle,
          year: item.year || extractYear(item.name),
        },
        variants: [{ item, label, tags }],
        priorities: [priority],
      });
    } else {
      let uniqueLabel = label;
      const dupCount = existing.variants.filter(
        (v) => v.label === uniqueLabel || v.label.startsWith(`${uniqueLabel} #`)
      ).length;
      if (dupCount > 0) uniqueLabel = `${label} #${dupCount + 1}`;

      existing.variants.push({ item, label: uniqueLabel, tags });
      existing.priorities.push(priority);

      if (!existing.primary.poster && item.poster) existing.primary.poster = item.poster;
      if (!existing.primary.backdrop && item.backdrop) existing.primary.backdrop = item.backdrop;
      if (!existing.primary.plot && item.plot) existing.primary.plot = item.plot;
      if (!existing.primary.genre && item.genre) existing.primary.genre = item.genre;
      if (!existing.primary.year && (item.year || extractYear(item.name))) {
        existing.primary.year = item.year || extractYear(item.name);
      }
      if (
        (!existing.primary.rating || parseFloat(existing.primary.rating) <= 0) &&
        item.rating &&
        parseFloat(item.rating) > 0
      ) {
        existing.primary.rating = item.rating;
      }
    }
  }

  const out: SeriesItem[] = [];
  for (const entry of map.values()) {
    if (entry.variants.length > 1) {
      const paired = entry.variants.map((v, i) => ({ v, p: entry.priorities[i] }));
      paired.sort((a, b) => a.p - b.p);
      const sortedVariants = paired.map((x) => x.v);
      const lead = sortedVariants[0].item;
      out.push({
        ...entry.primary,
        id: lead.id,
        playlistId: lead.playlistId,
        categoryId: lead.categoryId,
        categoryName: lead.categoryName,
        variants: sortedVariants,
      });
    } else {
      out.push(entry.primary);
    }
  }

  return out;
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
