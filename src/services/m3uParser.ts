import type {
  CategoryItem,
  EpgProgram,
  LiveChannel,
  PlaylistCatalog,
  SeriesEpisode,
  SeriesItem,
  VodItem,
} from '../types/media';
import { extractYear } from '../utils/dedupe';
import { shouldProxyMediaUrl } from '../config/proxy';

function parseAttributes(line: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([a-zA-Z0-9\-_]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    attrs[match[1].toLowerCase()] = match[2];
  }
  return attrs;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'geral'
  );
}

function detectSeriesPattern(name: string): { seriesName: string; season: number; episode: number } | null {
  const match = name.match(/^(.*?)\s+S(\d{1,2})\s*E(\d{1,3})/i);
  if (!match) return null;
  return {
    seriesName: match[1].replace(/[-–:|]+$/, '').trim(),
    season: parseInt(match[2], 10),
    episode: parseInt(match[3], 10),
  };
}

function isLikelyVod(url: string, groupName: string): boolean {
  const lowerUrl = url.toLowerCase();
  const lowerGroup = groupName.toLowerCase();
  if (lowerUrl.includes('/movie/') || /\.(mp4|mkv|avi|mov|webm)(\?|$)/i.test(lowerUrl)) {
    return true;
  }
  if (/(filme|movie|vod|cinema|lan[çc]amento)/i.test(lowerGroup) && !/(canal|tv|live|24h)/i.test(lowerGroup)) {
    return true;
  }
  return false;
}

export function parseM3uContent(playlistId: string, content: string, proxyUrl?: string): PlaylistCatalog {
  const lines = content.split(/\r?\n/);

  const liveChannels: LiveChannel[] = [];
  const vodItems: VodItem[] = [];
  const seriesMap = new Map<string, SeriesItem>();

  const liveCatCounts = new Map<string, { id: string; name: string; count: number }>();
  const vodCatCounts = new Map<string, { id: string; name: string; count: number }>();
  const seriesCatCounts = new Map<string, { id: string; name: string; count: number }>();

  let currentMeta: {
    name: string;
    attrs: Record<string, string>;
  } | null = null;

  let index = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.lastIndexOf(',');
      const metaPart = commaIdx >= 0 ? line.slice(0, commaIdx) : line;
      const titlePart = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : 'Sem título';
      const attrs = parseAttributes(metaPart);
      currentMeta = {
        name: titlePart || attrs['tvg-name'] || 'Sem título',
        attrs,
      };
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    // Stream URL line
    if (/^https?:\/\//i.test(line) || line.startsWith('/')) {
      index++;
      const attrs = currentMeta?.attrs || {};
      const name = currentMeta?.name || `Canal ${index}`;
      const groupName = attrs['group-title'] || 'Geral';
      const groupId = slugify(groupName);
      const logo = shouldProxyMediaUrl(attrs['tvg-logo'], proxyUrl);
      const tvgId = attrs['tvg-id'] || attrs['tvg-name'] || undefined;
      const streamUrl = proxyUrl ? applyProxy(line, proxyUrl) : line;

      const seriesMatch = detectSeriesPattern(name);
      if (seriesMatch || line.toLowerCase().includes('/series/')) {
        const seriesTitle = seriesMatch ? seriesMatch.seriesName : name;
        const seriesKey = `${playlistId}:series:${slugify(seriesTitle)}`;
        let series = seriesMap.get(seriesKey);
        if (!series) {
          series = {
            id: seriesKey,
            playlistId,
            name: seriesTitle,
            poster: logo,
            categoryId: groupId,
            categoryName: groupName,
            year: extractYear(seriesTitle),
            seasons: {},
          };
          seriesMap.set(seriesKey, series);
          const cat = seriesCatCounts.get(groupId) || { id: groupId, name: groupName, count: 0 };
          cat.count++;
          seriesCatCounts.set(groupId, cat);
        }
        const sNum = seriesMatch?.season || 1;
        const eNum = seriesMatch?.episode || (series.seasons?.[sNum]?.length || 0) + 1;
        const ep: SeriesEpisode = {
          id: `${seriesKey}:s${sNum}e${eNum}:${index}`,
          season: sNum,
          episodeNum: eNum,
          title: name,
          streamUrl,
          thumbnail: logo,
        };
        if (!series.seasons) series.seasons = {};
        if (!series.seasons[sNum]) series.seasons[sNum] = [];
        series.seasons[sNum].push(ep);
      } else if (isLikelyVod(line, groupName)) {
        vodItems.push({
          id: `${playlistId}:vod:${index}`,
          playlistId,
          name,
          streamUrl,
          poster: logo,
          categoryId: groupId,
          categoryName: groupName,
          year: extractYear(name),
        });
        const cat = vodCatCounts.get(groupId) || { id: groupId, name: groupName, count: 0 };
        cat.count++;
        vodCatCounts.set(groupId, cat);
      } else {
        liveChannels.push({
          id: `${playlistId}:live:${index}`,
          playlistId,
          num: liveChannels.length + 1,
          name,
          streamUrl,
          logo,
          categoryId: groupId,
          categoryName: groupName,
          epgChannelId: tvgId,
          hasArchive: Boolean(attrs['catchup'] || attrs['catchup-days']),
        });
        const cat = liveCatCounts.get(groupId) || { id: groupId, name: groupName, count: 0 };
        cat.count++;
        liveCatCounts.set(groupId, cat);
      }

      currentMeta = null;
    }
  }

  const toSortedCats = (map: Map<string, CategoryItem>): CategoryItem[] =>
    Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return {
    playlistId,
    syncedAt: Date.now(),
    liveCategories: toSortedCats(liveCatCounts),
    liveChannels,
    vodCategories: toSortedCats(vodCatCounts),
    vodItems,
    seriesCategories: toSortedCats(seriesCatCounts),
    seriesItems: Array.from(seriesMap.values()),
    epgByChannel: {},
  };
}

function parseXmltvDate(raw: string): number {
  // Format: YYYYMMDDHHMMSS +0000
  const m = raw.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-]\d{4}))?/);
  if (!m) return Date.now();
  const [, y, mo, d, h, mi, s, tz] = m;
  const isoTz = tz ? `${tz.slice(0, 3)}:${tz.slice(3)}` : 'Z';
  const parsed = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}${isoTz}`);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .trim();
}

export function parseXmltvContent(xmlContent: string): Record<string, EpgProgram[]> {
  const epgByChannel: Record<string, EpgProgram[]> = {};
  const now = Date.now();
  const minWindow = now - 4 * 3600 * 1000;
  const maxWindow = now + 28 * 3600 * 1000;

  const pushProgram = (
    channelId: string,
    start: number,
    end: number,
    title: string,
    description?: string,
    category?: string
  ) => {
    if (end < minWindow || start > maxWindow) return;
    const prog: EpgProgram = {
      id: `${channelId}:${start}`,
      channelId,
      title: title || 'Programação',
      description,
      start,
      end,
      category,
    };
    if (!epgByChannel[channelId]) epgByChannel[channelId] = [];
    epgByChannel[channelId].push(prog);

    const lower = channelId.toLowerCase().trim();
    if (lower && lower !== channelId) {
      if (!epgByChannel[lower]) epgByChannel[lower] = [];
      epgByChannel[lower].push(prog);
    }
  };

  try {
    // Fast streaming regex parser for large Xtream XMLTV dumps (>1.5MB) so UI stays 60fps
    if (xmlContent.length > 1_500_000) {
      const progRegex = /<programme\s+([^>]+)>([\s\S]*?)<\/programme>/gi;
      let match: RegExpExecArray | null;
      while ((match = progRegex.exec(xmlContent)) !== null) {
        const attrs = match[1];
        const body = match[2];
        const chMatch = attrs.match(/channel="([^"]+)"/i);
        const startMatch = attrs.match(/start="([^"]+)"/i);
        const stopMatch = attrs.match(/stop="([^"]+)"/i);
        if (!chMatch || !startMatch || !stopMatch) continue;

        const start = parseXmltvDate(startMatch[1]);
        const end = parseXmltvDate(stopMatch[1]);
        if (end < minWindow || start > maxWindow) continue;

        const titleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descMatch = body.match(/<desc[^>]*>([\s\S]*?)<\/desc>/i);
        const catMatch = body.match(/<category[^>]*>([\s\S]*?)<\/category>/i);

        pushProgram(
          decodeXmlEntities(chMatch[1]),
          start,
          end,
          titleMatch ? decodeXmlEntities(titleMatch[1]) : 'Programação',
          descMatch ? decodeXmlEntities(descMatch[1]) : undefined,
          catMatch ? decodeXmlEntities(catMatch[1]) : undefined
        );
      }
    } else {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlContent, 'text/xml');
      const nodes = doc.getElementsByTagName('programme');
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const channelId = node.getAttribute('channel');
        const startAttr = node.getAttribute('start');
        const stopAttr = node.getAttribute('stop');
        if (!channelId || !startAttr || !stopAttr) continue;

        const start = parseXmltvDate(startAttr);
        const end = parseXmltvDate(stopAttr);
        const title = node.getElementsByTagName('title')[0]?.textContent?.trim() || 'Programação';
        const desc = node.getElementsByTagName('desc')[0]?.textContent?.trim();
        const cat = node.getElementsByTagName('category')[0]?.textContent?.trim();
        pushProgram(channelId, start, end, title, desc, cat);
      }
    }

    for (const key of Object.keys(epgByChannel)) {
      epgByChannel[key].sort((a, b) => a.start - b.start);
    }
  } catch {
    // Return partial or empty on malformed XML
  }
  return epgByChannel;
}

export function applyProxy(url: string, proxyUrl?: string): string {
  if (!proxyUrl?.trim()) return url;
  const trimmed = proxyUrl.trim();
  if (trimmed.includes('{url}')) {
    return trimmed.replace('{url}', encodeURIComponent(url));
  }
  const sep = trimmed.endsWith('/') || trimmed.endsWith('=') || trimmed.endsWith('?') ? '' : '/';
  return `${trimmed}${sep}${encodeURIComponent(url)}`;
}

export async function fetchM3uCatalog(
  playlistId: string,
  config: { url?: string; epgUrl?: string; proxyUrl?: string; rawContent?: string; rawEpgContent?: string }
): Promise<PlaylistCatalog> {
  let m3uText = config.rawContent || '';
  if (!m3uText && config.url) {
    const targetUrl = applyProxy(config.url.trim(), config.proxyUrl);
    const res = await fetch(targetUrl);
    if (!res.ok) {
      throw new Error(`Falha ao baixar lista M3U (HTTP ${res.status})`);
    }
    m3uText = await res.text();
  }

  if (!m3uText.trim()) {
    throw new Error('Conteúdo M3U vazio. Verifique a URL ou o arquivo selecionado.');
  }

  const catalog = parseM3uContent(playlistId, m3uText, config.proxyUrl);

  let epgText = config.rawEpgContent || '';
  if (!epgText && config.epgUrl?.trim()) {
    try {
      const epgRes = await fetch(applyProxy(config.epgUrl.trim(), config.proxyUrl));
      if (epgRes.ok) {
        epgText = await epgRes.text();
      }
    } catch {
      // EPG is optional; don't block playlist load
    }
  }

  if (epgText) {
    catalog.epgByChannel = parseXmltvContent(epgText);
  }

  return catalog;
}
