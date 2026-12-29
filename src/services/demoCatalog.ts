import type { EpgProgram, LiveChannel, PlaylistCatalog, PlaylistSource, SeriesItem, VodItem } from '../types/media';

export const DEMO_PLAYLIST_ID = 'demo-open-streams';
export const IPTV_COM_BRAZIL_M3U_URL =
  'https://raw.githubusercontent.com/iptv-com/iptv/main/lists/brazil.m3u';

export function createDemoPlaylistSource(): PlaylistSource {
  return {
    id: DEMO_PLAYLIST_ID,
    name: 'Demonstração (TV Aberta BR + Streams Livres)',
    type: 'demo',
    addedAt: Date.now(),
    lastSyncedAt: Date.now(),
    stats: { live: 20, movies: 12, series: 3 },
  };
}

function buildSchedule(channelId: string, slots: { title: string; desc: string; mins: number }[]): EpgProgram[] {
  const now = Date.now();
  const baseHour = new Date(now);
  baseHour.setMinutes(0, 0, 0);
  let cursor = baseHour.getTime() - 60 * 60 * 1000;

  return slots.map((s, idx) => {
    const start = cursor;
    const end = cursor + s.mins * 60 * 1000;
    cursor = end;
    return {
      id: `${channelId}-epg-${idx}`,
      channelId,
      title: s.title,
      description: s.desc,
      start,
      end,
    };
  });
}

export function buildDemoCatalog(): PlaylistCatalog {
  const liveChannels: LiveChannel[] = [
    {
      id: 'demo:live:1',
      playlistId: DEMO_PLAYLIST_ID,
      num: 1,
      name: 'Blender Cinema 4K',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      categoryId: 'cinema',
      categoryName: 'Cinema & Animação',
      epgChannelId: 'blender-cinema',
      quality: 'FHD',
    },
    {
      id: 'demo:live:2',
      playlistId: DEMO_PLAYLIST_ID,
      num: 2,
      name: 'Sci-Fi Vision HLS',
      streamUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
      categoryId: 'cinema',
      categoryName: 'Cinema & Animação',
      epgChannelId: 'scifi-vision',
      quality: 'HD',
    },
    {
      id: 'demo:live:3',
      playlistId: DEMO_PLAYLIST_ID,
      num: 3,
      name: 'Sintel Studio Channel',
      streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
      categoryId: 'cinema',
      categoryName: 'Cinema & Animação',
      epgChannelId: 'sintel-studio',
      quality: '4K',
    },
    {
      id: 'demo:live:4',
      playlistId: DEMO_PLAYLIST_ID,
      num: 4,
      name: 'Tech & Dev Broadcast',
      streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
      categoryId: 'tech',
      categoryName: 'Tecnologia & Ciência',
      epgChannelId: 'tech-dev',
      quality: 'FHD',
    },
    {
      id: 'demo:live:5',
      playlistId: DEMO_PLAYLIST_ID,
      num: 5,
      name: 'Natureza & Viagens 24h',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      categoryId: 'doc',
      categoryName: 'Documentários',
      epgChannelId: 'nature-24h',
      quality: 'HD',
    },
    {
      id: 'demo:live:6',
      playlistId: DEMO_PLAYLIST_ID,
      num: 6,
      name: 'Arena Esportes Test Feed',
      streamUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
      categoryId: 'sports',
      categoryName: 'Esportes & Eventos',
      epgChannelId: 'arena-sports',
      quality: 'FHD',
    },
    {
      id: 'demo:live:7',
      playlistId: DEMO_PLAYLIST_ID,
      num: 7,
      name: 'Música & Lounge Visual',
      streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
      categoryId: 'music',
      categoryName: 'Música & Cultura',
      epgChannelId: 'music-lounge',
      quality: 'HD',
    },
    {
      id: 'demo:live:8',
      playlistId: DEMO_PLAYLIST_ID,
      num: 8,
      name: 'Notícias Global Live',
      streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
      categoryId: 'news',
      categoryName: 'Notícias',
      epgChannelId: 'news-global',
      quality: 'FHD',
    },
  ];

  // Intentionally includes [4K], [FHD] and [L] duplicates to showcase automatic smart grouping
  const vodItems: VodItem[] = [
    {
      id: 'demo:vod:1',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Tears of Steel (2012)',
      streamUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
      poster: 'https://mango.blender.org/wp-content/uploads/2013/05/01_thom_celia_bridge.jpg',
      categoryId: 'scifi',
      categoryName: 'Ficção Científica',
      rating: '8.1',
      year: '2012',
      plot: 'Em uma Amsterdã futurista, um grupo de guerreiros e cientistas tenta reviver um evento crucial do passado para salvar a cidade de robôs destrutivos. Curta aberto da Blender Foundation.',
    },
    {
      id: 'demo:vod:2',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Tears of Steel [4K] (2012)',
      streamUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
      poster: 'https://mango.blender.org/wp-content/uploads/2013/05/01_thom_celia_bridge.jpg',
      categoryId: 'scifi',
      categoryName: 'Ficção Científica',
      rating: '8.1',
      year: '2012',
      plot: 'Versão Ultra HD (4K) do curta aberto da Blender Foundation.',
    },
    {
      id: 'demo:vod:3',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Tears of Steel [L] (2012)',
      streamUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
      poster: 'https://mango.blender.org/wp-content/uploads/2013/05/01_thom_celia_bridge.jpg',
      categoryId: 'scifi',
      categoryName: 'Ficção Científica',
      rating: '8.1',
      year: '2012',
      plot: 'Versão Legendada do curta aberto da Blender Foundation.',
    },
    {
      id: 'demo:vod:4',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Big Buck Bunny (2008)',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      poster: 'https://peach.blender.org/wp-content/uploads/title_anouncement.jpg',
      categoryId: 'animation',
      categoryName: 'Animação',
      rating: '7.9',
      year: '2008',
      plot: 'Um coelho gigante e pacífico decide reagir quando três roedores provocadores perturbam sua manhã tranquila na floresta.',
    },
    {
      id: 'demo:vod:5',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Big Buck Bunny [4K] (2008)',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      poster: 'https://peach.blender.org/wp-content/uploads/title_anouncement.jpg',
      categoryId: 'animation',
      categoryName: 'Animação',
      rating: '7.9',
      year: '2008',
      plot: 'Versão remasterizada em 4K de Big Buck Bunny (Blender Open Movie).',
    },
    {
      id: 'demo:vod:6',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Sintel (2010)',
      streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
      poster: 'https://durian.blender.org/wp-content/uploads/2010/06/05.8b_comp_000272.jpg',
      categoryId: 'fantasy',
      categoryName: 'Fantasia & Aventura',
      rating: '8.4',
      year: '2010',
      plot: 'Uma jovem solitária chamada Sintel percorre terras perigosas em busca de um bebê dragão com quem criou uma profunda amizade.',
    },
    {
      id: 'demo:vod:7',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Sintel [4K] (2010)',
      streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
      poster: 'https://durian.blender.org/wp-content/uploads/2010/06/05.8b_comp_000272.jpg',
      categoryId: 'fantasy',
      categoryName: 'Fantasia & Aventura',
      rating: '8.4',
      year: '2010',
    },
    {
      id: 'demo:vod:8',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Sintel [L] (2010)',
      streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
      poster: 'https://durian.blender.org/wp-content/uploads/2010/06/05.8b_comp_000272.jpg',
      categoryId: 'fantasy',
      categoryName: 'Fantasia & Aventura',
      rating: '8.4',
      year: '2010',
    },
    {
      id: 'demo:vod:9',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Elephants Dream (2006)',
      streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      poster: 'https://orange.blender.org/wp-content/themes/orange/images/media/gallery/s1_proog.jpg',
      categoryId: 'scifi',
      categoryName: 'Ficção Científica',
      rating: '7.4',
      year: '2006',
      plot: 'Dois amigos exploram o interior surreal de uma máquina colossal, onde cada um enxerga a realidade de forma diferente.',
    },
    {
      id: 'demo:vod:10',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'For Bigger Blazes [FHD] (2020)',
      streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      categoryId: 'action',
      categoryName: 'Ação',
      rating: '7.1',
      year: '2020',
      plot: 'Clipe de demonstração de vídeo aberto em alta definição para validação do player VOD.',
    },
    {
      id: 'demo:vod:11',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'For Bigger Escapes (2020)',
      streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
      categoryId: 'action',
      categoryName: 'Ação',
      rating: '7.0',
      year: '2020',
      plot: 'Amostra pública de streaming MP4 de carregamento rápido.',
    },
    {
      id: 'demo:vod:12',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Subaru Outback On Street And Dirt (2021)',
      streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
      categoryId: 'doc',
      categoryName: 'Documentários',
      rating: '7.3',
      year: '2021',
      plot: 'Teste de estrada e movimento em vídeo aberto para avaliação de taxa de quadros.',
    },
  ];

  const seriesItems: SeriesItem[] = [
    {
      id: 'demo:series:1',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Coleção Blender Open Movies',
      poster: 'https://durian.blender.org/wp-content/uploads/2010/06/05.8b_comp_000272.jpg',
      categoryId: 'animation',
      categoryName: 'Animação & Arte',
      rating: '8.7',
      year: '2024',
      genre: 'Animação, Ficção, Fantasia',
      plot: 'Série demonstrativa reunindo obras abertas da Blender Foundation organizadas por temporada e episódio.',
      seasons: {
        1: [
          {
            id: 'demo:ep:101',
            season: 1,
            episodeNum: 1,
            title: 'Episódio 1 — Big Buck Bunny',
            streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
            duration: '09:56',
            plot: 'Abertura da coleção de animações abertas em HLS adaptativo.',
          },
          {
            id: 'demo:ep:102',
            season: 1,
            episodeNum: 2,
            title: 'Episódio 2 — Sintel',
            streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
            duration: '14:48',
            plot: 'A jornada épica de Sintel em busca de Scales.',
          },
          {
            id: 'demo:ep:103',
            season: 1,
            episodeNum: 3,
            title: 'Episódio 3 — Tears of Steel',
            streamUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
            duration: '12:14',
            plot: 'Ficção científica com efeitos visuais abertos.',
          },
        ],
        2: [
          {
            id: 'demo:ep:201',
            season: 2,
            episodeNum: 1,
            title: 'Episódio 1 — Elephants Dream',
            streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
            duration: '10:53',
            plot: 'O primeiro curta aberto produzido com software livre.',
          },
        ],
      },
    },
    {
      id: 'demo:series:2',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Engenharia de Streaming HLS',
      poster: 'https://mango.blender.org/wp-content/uploads/2013/05/01_thom_celia_bridge.jpg',
      categoryId: 'tech',
      categoryName: 'Tecnologia',
      rating: '8.2',
      year: '2025',
      genre: 'Tecnologia, Documentário',
      plot: 'Episódios técnicos de teste com streams adaptativos Apple fMP4 e Mux HLS.',
      seasons: {
        1: [
          {
            id: 'demo:ep:301',
            season: 1,
            episodeNum: 1,
            title: 'HLS Adaptativo (fMP4)',
            streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
            duration: '30:00',
            plot: 'Stream oficial de referência fMP4 multi-bitrate.',
          },
          {
            id: 'demo:ep:302',
            season: 1,
            episodeNum: 2,
            title: 'Mux Multi-Bitrate Test',
            streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
            duration: '09:56',
            plot: 'Teste de troca suave de qualidade em rede variável.',
          },
        ],
      },
    },
    {
      id: 'demo:series:3',
      playlistId: DEMO_PLAYLIST_ID,
      name: 'Expedições em Movimento',
      poster: 'https://peach.blender.org/wp-content/uploads/title_anouncement.jpg',
      categoryId: 'doc',
      categoryName: 'Documentários',
      rating: '7.8',
      year: '2025',
      genre: 'Aventura, Documentário',
      plot: 'Série de demonstração para testar histórico, favoritos e navegação por episódios.',
      seasons: {
        1: [
          {
            id: 'demo:ep:401',
            season: 1,
            episodeNum: 1,
            title: 'Estrada e Terra',
            streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
            duration: '09:54',
          },
          {
            id: 'demo:ep:402',
            season: 1,
            episodeNum: 2,
            title: 'Grandes Escapadas',
            streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
            duration: '00:15',
          },
        ],
      },
    },
  ];

  const epgByChannel: Record<string, EpgProgram[]> = {
    'blender-cinema': buildSchedule('blender-cinema', [
      { title: 'Abertura do Estúdio', desc: 'Bastidores de animação 3D aberta.', mins: 45 },
      { title: 'Sessão Especial: Big Buck Bunny', desc: 'Exibição em alta definição sem cortes.', mins: 60 },
      { title: 'Maratona Curtas Premiados', desc: 'Seleção de curtas independentes internacionais.', mins: 75 },
      { title: 'Cinema da Madrugada', desc: 'Clássicos digitais restaurados.', mins: 90 },
    ]),
    'scifi-vision': buildSchedule('scifi-vision', [
      { title: 'Horizontes Futuros', desc: 'Debate sobre ficção científica moderna.', mins: 50 },
      { title: 'Tears of Steel — Versão Diretor', desc: 'Ficção científica em Amsterdã futurista.', mins: 70 },
      { title: 'Crônicas Espaciais', desc: 'Exploração interplanetária e astronomia.', mins: 60 },
      { title: 'Sinais do Universo', desc: 'Documentário especial sobre exoplanetas.', mins: 60 },
    ]),
    'sintel-studio': buildSchedule('sintel-studio', [
      { title: 'Arte Conceitual ao Vivo', desc: 'Processo criativo de mundos fantásticos.', mins: 40 },
      { title: 'Sintel em 4K UHD', desc: 'Aventura épica da Blender Foundation.', mins: 80 },
      { title: 'Trilhas Sonoras Épicas', desc: 'Orquestra e design de som no cinema.', mins: 60 },
      { title: 'Making Of Completo', desc: 'Entrevistas com a equipe de direção.', mins: 60 },
    ]),
    'tech-dev': buildSchedule('tech-dev', [
      { title: 'Code & Coffee', desc: 'Novidades sobre desenvolvimento web e Android TV.', mins: 60 },
      { title: 'Streaming & Codecs na Prática', desc: 'Como funciona HLS, DASH e Media3.', mins: 60 },
      { title: 'Arquitetura Open Source', desc: 'Projetos comunitários em destaque.', mins: 60 },
      { title: 'Tech Radar Noturno', desc: 'Resumo diário do ecossistema de tecnologia.', mins: 60 },
    ]),
    'nature-24h': buildSchedule('nature-24h', [
      { title: 'Florestas do Mundo', desc: 'Imagens aéreas em alta definição.', mins: 60 },
      { title: 'Vida Selvagem: Expedição Sul', desc: 'Fauna e ecossistemas preservados.', mins: 60 },
      { title: 'Oceanos Profundos', desc: 'Mergulho nos recifes mais remotos.', mins: 60 },
      { title: 'Paisagens Noturnas', desc: 'Timelapse sob o céu estrelado.', mins: 60 },
    ]),
    'arena-sports': buildSchedule('arena-sports', [
      { title: 'Aquecimento da Rodada', desc: 'Análises pré-jogo e estatísticas.', mins: 55 },
      { title: 'Transmissão de Teste — Esportes', desc: 'Feed demonstrativo de alta taxa de quadros.', mins: 90 },
      { title: 'Mesa Redonda & Melhores Momentos', desc: 'Revisão dos lances decisivos.', mins: 60 },
    ]),
    'music-lounge': buildSchedule('music-lounge', [
      { title: 'Sessão Acústica', desc: 'Música instrumental para trabalhar e relaxar.', mins: 60 },
      { title: 'Lo-Fi & Synthwave Visuals', desc: 'Seleção contínua sem intervalos.', mins: 90 },
      { title: 'Clássicos do Jazz', desc: 'Gravações ao vivo remasterizadas.', mins: 90 },
    ]),
    'news-global': buildSchedule('news-global', [
      { title: 'Boletim da Manhã', desc: 'Principais destaques internacionais.', mins: 60 },
      { title: 'Jornal Global Ao Vivo', desc: 'Cobertura contínua de economia e ciência.', mins: 60 },
      { title: 'Análise Internacional', desc: 'Correspondentes ao redor do mundo.', mins: 60 },
      { title: 'Resumo do Dia', desc: 'Os fatos mais relevantes em 60 minutos.', mins: 60 },
    ]),
  };

  return {
    playlistId: DEMO_PLAYLIST_ID,
    syncedAt: Date.now(),
    liveCategories: [
      { id: 'cinema', name: 'Cinema & Animação', count: 3 },
      { id: 'tech', name: 'Tecnologia & Ciência', count: 1 },
      { id: 'doc', name: 'Documentários', count: 1 },
      { id: 'sports', name: 'Esportes & Eventos', count: 1 },
      { id: 'music', name: 'Música & Cultura', count: 1 },
      { id: 'news', name: 'Notícias', count: 1 },
    ],
    liveChannels,
    vodCategories: [
      { id: 'scifi', name: 'Ficção Científica', count: 4 },
      { id: 'animation', name: 'Animação', count: 2 },
      { id: 'fantasy', name: 'Fantasia & Aventura', count: 3 },
      { id: 'action', name: 'Ação', count: 2 },
      { id: 'doc', name: 'Documentários', count: 1 },
    ],
    vodItems,
    seriesCategories: [
      { id: 'animation', name: 'Animação & Arte', count: 1 },
      { id: 'tech', name: 'Tecnologia', count: 1 },
      { id: 'doc', name: 'Documentários', count: 1 },
    ],
    seriesItems,
    epgByChannel,
  };
}

function extractM3uAttr(line: string, attr: string): string {
  const m = line.match(new RegExp(`${attr}="([^"]*)"`, 'i'));
  return m ? m[1].trim() : '';
}

function detectDemoQuality(name: string): LiveChannel['quality'] {
  if (/2160p|4k|uhd/i.test(name)) return '4K';
  if (/1080p|fhd/i.test(name)) return 'FHD';
  if (/720p|\bhd\b/i.test(name)) return 'HD';
  return 'SD';
}

function parseOpenBrazilChannels(m3uText: string): LiveChannel[] {
  const lines = m3uText.split(/\r?\n/);
  const result: LiveChannel[] = [];
  let pendingInfo: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      pendingInfo = line;
      continue;
    }
    if (line.startsWith('#')) continue;

    if (pendingInfo) {
      const url = line;
      const info = pendingInfo;
      pendingInfo = null;

      // Keep only HTTPS HLS streams and skip broken/empty-token or non-24/7 entries
      if (!url.startsWith('https://')) continue;
      if (/[?&]token=$/i.test(url)) continue;

      const commaIdx = info.lastIndexOf(',');
      const rawName = commaIdx >= 0 ? info.slice(commaIdx + 1).trim() : 'Canal Aberto BR';
      if (/\[Not 24\/7\]/i.test(rawName)) continue;

      const cleanName = rawName.replace(/\s*\(\d+p\)/gi, '').trim() || rawName;
      const logo = extractM3uAttr(info, 'tvg-logo') || undefined;
      const tvgId = extractM3uAttr(info, 'tvg-id') || `br-open-${result.length + 1}`;
      const idx = result.length + 1;

      result.push({
        id: `demo:br:${idx}`,
        playlistId: DEMO_PLAYLIST_ID,
        num: idx,
        name: cleanName,
        logo,
        streamUrl: url,
        categoryId: 'br-abertos',
        categoryName: 'TV Aberta Brasil (iptv-com)',
        epgChannelId: tvgId,
        quality: detectDemoQuality(rawName),
      });
    }
  }

  return result;
}

/**
 * Loads the VISTUNO Demo Catalog enriched with live public Brazilian open-TV streams
 * from https://github.com/iptv-com/iptv (lists/brazil.m3u), with graceful fallback
 * to the built-in open streams if offline.
 */
export async function buildDemoCatalogWithOpenBrazilTv(): Promise<PlaylistCatalog> {
  const base = buildDemoCatalog();

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(IPTV_COM_BRAZIL_M3U_URL, {
      signal: controller.signal,
      cache: 'no-cache',
    });
    window.clearTimeout(timer);

    if (!res.ok) return base;
    const text = await res.text();
    const brChannels = parseOpenBrazilChannels(text);
    if (brChannels.length === 0) return base;

    const extraEpg: Record<string, EpgProgram[]> = {};
    for (const ch of brChannels) {
      const key = ch.epgChannelId || ch.id;
      extraEpg[key] = buildSchedule(key, [
        {
          title: `${ch.name} — Sinal Aberto ao Vivo`,
          desc: 'Transmissão pública aberta integrada via repositório iptv-com/iptv (Brasil).',
          mins: 180,
        },
        {
          title: 'Programação Contínua (TV Aberta BR)',
          desc: 'Sinal aberto gratuito disponibilizado pela emissora.',
          mins: 180,
        },
      ]);
    }

    const renumberedBaseChannels = base.liveChannels.map((ch, idx) => ({
      ...ch,
      num: brChannels.length + idx + 1,
    }));

    return {
      ...base,
      syncedAt: Date.now(),
      liveCategories: [
        { id: 'br-abertos', name: 'TV Aberta Brasil (iptv-com)', count: brChannels.length },
        ...base.liveCategories,
      ],
      liveChannels: [...brChannels, ...renumberedBaseChannels],
      epgByChannel: {
        ...base.epgByChannel,
        ...extraEpg,
      },
    };
  } catch {
    return base;
  }
}
