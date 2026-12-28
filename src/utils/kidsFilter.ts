import type { LiveChannel, SeriesItem, VodItem } from '../types/media';
import { normalizeText } from './dedupe';

/**
 * ULTRA-STRICT KIDS SAFETY FILTER (Zero Adult / Horror / Violence / Adult-Animation Leaks)
 *
 * Strategy:
 * 1) Hard Blocklist (checked across title, category, genre AND plot using word boundaries) ALWAYS wins.
 * 2) Blocked generic/adult streaming hubs (e.g. "Disney+" / "Star+" / "Netflix" / "Terror" / "Ação")
 *    are NEVER trusted as kids folders, because they mix R-rated / +16 / +18 titles.
 * 3) Items enter VISTUNO KIDS ONLY if:
 *    - They belong to an unmistakably dedicated Kids category (e.g. "Infantil", "Kids", "Desenhos", "Pixar"), OR
 *    - They are a verified dedicated Kids TV channel (e.g. Gloob, Discovery Kids, Cartoon Network, Nick Jr), OR
 *    - Their title explicitly matches a verified children's franchise (Peppa Pig, Patrulha Canina, Bluey, Frozen...).
 */

const BLOCKED_TERMS_REGEX = new RegExp(
  '\\b(' +
    [
      // Adult / Sexual / +18
      'adulto',
      'adultos',
      'adult',
      'xxx',
      'porno',
      'porn',
      'erotico',
      'erotica',
      'erotic',
      'sexy',
      'sexo',
      'sex',
      'sextreme',
      'playboy',
      'venus',
      'privet',
      'private',
      'hentai',
      'ecchi',
      'nude',
      'nudes',
      'nua',
      'nuas',
      'pelada',
      'pelado',
      'brazzers',
      'bangbros',
      'xvideos',
      'pornhub',
      'redtube',
      'onlyfans',
      'camgirl',
      'strip',
      'stripper',
      'prostituta',
      'prostituicao',
      'fetish',
      'fetiche',
      'bdsm',
      'swing',
      'putaria',
      'safada',
      'safado',
      'proibido',
      'proibidos',
      'proibida',
      'hot',
      'caliente',
      'seduction',
      'seducao',
      'prazer',
      'orgasmo',
      // Horror / Gore / Supernatural
      'terror',
      'horror',
      'slasher',
      'gore',
      'thriller',
      'suspense',
      'assassino',
      'assassina',
      'assassinato',
      'matador',
      'serial killer',
      'killer',
      'murder',
      'homicidio',
      'sangue',
      'sangrento',
      'blood',
      'bloody',
      'zumbi',
      'zumbis',
      'zombie',
      'zombies',
      'exorcista',
      'exorcismo',
      'demonio',
      'demonios',
      'demon',
      'diabo',
      'satan',
      'satanico',
      'invocacao',
      'maldicao',
      'amaldicoado',
      'macabro',
      'pesadelo',
      'psicopata',
      'canibal',
      'massacre',
      'chacina',
      'cemiterio',
      'cadaver',
      'autopsia',
      'morte',
      'mortos',
      'inferno',
      'hell',
      'annabelle',
      'chucky',
      'it a coisa',
      'panico',
      'jogos mortais',
      'saw',
      'halloween',
      'sexta feira 13',
      'freddy',
      'jason',
      // Crime / Violence / War / Drugs
      'crime',
      'criminal',
      'policial',
      'guerra',
      'war',
      'narcos',
      'cartel',
      'trafico',
      'traficante',
      'drogas',
      'cocaina',
      'mafia',
      'gangster',
      'gangue',
      'favela',
      'presidio',
      'prisao',
      'sequestro',
      'estupro',
      'rape',
      'violencia',
      'vinganca',
      'atirador',
      'sniper',
      'tiroteio',
      'mercenario',
      'mercenarios',
      'combate',
      'ufc',
      'mma',
      'boxe',
      'luta livre',
      'aposta',
      'cassino',
      // Adult animation & mature franchises that often sit inside "Animação" or "Disney+"
      'deadpool',
      'south park',
      'rick and morty',
      'rick e morty',
      'family guy',
      'uma familia da pesada',
      'familia da pesada',
      'american dad',
      'bojack',
      'hazbin hotel',
      'helluva boss',
      'adult swim',
      'festa da salsicha',
      'sausage party',
      'invincible',
      'invencivel',
      'castlevania',
      'berserk',
      'chainsaw man',
      'attack on titan',
      'shingeki',
      'tokyo ghoul',
      'goblin slayer',
      'death note',
      'jujutsu kaisen',
      'demon slayer',
      'kimetsu',
      'cyberpunk edgerunners',
      'love death robots',
      'arcane',
      'the boys',
      'euphoria',
      'game of thrones',
      'house of the dragon',
      'breaking bad',
      'walking dead',
      'stranger things',
      'round 6',
      'squid game',
      'simpsons',
      'os simpsons',
      'futurama',
      'desencanto',
      'big mouth',
      'beavis',
      'fritz the cat',
      'akira',
      'elfen lied',
      'hellsing',
      'devilman',
      'alien',
      'predador',
      'predator',
      'logan',
      'coringa',
      'joker',
      'esquadrao suicida',
      'pacificadora',
      'peacemaker',
      'shogun',
      'the bear',
      'grey s anatomy',
      'greys anatomy',
      'american horror',
      'sons of anarchy',
      'dexter',
      'hannibal',
      'naruto shippuden',
      'solo leveling',
      'bleach',
      'one punch',
      'hunter x hunter',
      'stand up',
      'novela',
      'novelas',
      'dorama',
      'doramas',
      'k drama',
    ].join('|') +
    ')\\b',
  'i'
);

const RAW_SYMBOL_BLOCK_REGEX = /(\+18|18\+|xxx|x{3,}|proibid[oa]|\badult|\bporn)/i;

/**
 * Categories that are explicitly mixed/adult streaming hubs and must NEVER count as safe Kids folders.
 */
const UNSAFE_CATEGORY_REGEX =
  /\b(adulto|adult|xxx|terror|horror|suspense|thriller|crime|policial|acao|action|guerra|war|drama|romance|faroeste|western|documentario|esporte|esportes|sports|futebol|ufc|lutas|noticias|news|jornalismo|novela|novelas|dorama|doramas|reality|religioso|religiao|musica|shows|stand up|star\+|star plus|disney\+|disney plus|netflix|prime video|amazon|hbo|max|apple tv|paramount|globoplay|telecine|premiere|combate|lancamento|lancamentos|cinema|legendado|legendados|4k|uhd|nacional|nacionais|classicos do cinema|animes|anime)\b/i;

/**
 * Unmistakable dedicated Kids category names.
 */
const SAFE_KIDS_CATEGORY_REGEX =
  /\b(infantil|infantis|kids|crianca|criancas|desenhos|desenho animado|desenhos animados|animacao infantil|animacoes infantis|filmes infantis|series infantis|canais infantis|disney junior|disney jr|pixar|dreamworks|gloob|gloobinho|discovery kids|nick jr|nickjr|cartoon network|cartoonito|boomerang|baby tv|babytv|zoo moo|zoomoo|tv ra tim bum|ratimbum|tooncast|galinha pintadinha|mundo bita|turma da monica|patrulha canina|peppa pig|barbie)\b/i;

/**
 * Verified dedicated Kids Live TV channel names.
 */
const SAFE_KIDS_CHANNEL_REGEX =
  /\b(gloob|gloobinho|discovery kids|cartoon network|cartoonito|boomerang|nick jr|nickjr|nickelodeon|disney junior|disney jr|disney channel|disney xd|baby tv|babytv|zoo moo|zoomoo|tv ra tim bum|ra tim bum|ratimbum|tooncast|dreamworks|lulli|kidsa|infantil|kids|desenhos)\b/i;

/**
 * Verified child-safe franchise titles (used as secondary match ONLY if category is NOT an unsafe adult/horror/action folder).
 */
const SAFE_KIDS_FRANCHISE_REGEX = new RegExp(
  '\\b(' +
    [
      'peppa pig',
      'patrulha canina',
      'paw patrol',
      'galinha pintadinha',
      'mundo bita',
      'bolofofos',
      'turma da monica',
      'bob esponja',
      'spongebob',
      'bluey',
      'cocomelon',
      'masha e o urso',
      'masha and the bear',
      'dora a aventureira',
      'o show da luna',
      'show da luna',
      'peixonauta',
      'pocoyo',
      'george o curioso',
      'curious george',
      'casa magica da gabby',
      'gabbys dollhouse',
      'frozen',
      'toy story',
      'procurando nemo',
      'procurando dory',
      'monstros s a',
      'universidade monstros',
      'divertida mente',
      'inside out',
      'encanto',
      'moana',
      'zootopia',
      'minions',
      'meu malvado favorito',
      'shrek',
      'madagascar',
      'kung fu panda',
      'como treinar o seu dragao',
      'a era do gelo',
      'os incriveis',
      'ratatouille',
      'up altas aventuras',
      'wall e',
      'valente',
      'enrolados',
      'o rei leao',
      'rei leao',
      'aladdin',
      'a pequena sereia',
      'a bela e a fera',
      'cinderela',
      'branca de neve',
      'pinoquio',
      'dumbo',
      'bambi',
      'ursinho pooh',
      'winnie the pooh',
      'mickey mouse',
      'a casa do mickey',
      'minnie',
      'pato donald',
      'barbie',
      'polly pocket',
      'my little pony',
      'hello kitty',
      'garfield',
      'scooby doo',
      'tom e jerry',
      'tom and jerry',
      'looney tunes',
      'pernalonga',
      'pica pau',
      'pantera cor de rosa',
      'ben 10',
      'super mario bros',
      'sonic o filme',
      'pokemon',
      'smurfs',
      'os smurfs',
      'hotel transilvania',
      'vida de inseto',
      'a fuga das galinhas',
      'trolls',
      'sing quem canta',
      'pets a vida secreta',
      'big buck bunny',
      '31 minutos',
      'castelo ra tim bum',
      'cocorico',
      'bubu e as corujinhas',
      'palavra cantada',
      '3 palavrinhas',
      'lucas neto',
      'luccas neto',
      'os aventureiros',
      'chaves animado',
    ].join('|') +
    ')\\b',
  'i'
);

export function isBlockedForKids(
  name: string,
  categoryName: string,
  extraMeta?: string
): boolean {
  const rawCombined = `${name} ${categoryName} ${extraMeta || ''}`;
  if (RAW_SYMBOL_BLOCK_REGEX.test(rawCombined)) return true;
  const norm = normalizeText(rawCombined);
  return BLOCKED_TERMS_REGEX.test(norm);
}

export function isKidsChannel(ch: LiveChannel): boolean {
  if (isBlockedForKids(ch.name, ch.categoryName)) return false;
  const normCat = normalizeText(ch.categoryName);
  const normName = normalizeText(ch.name);

  if (SAFE_KIDS_CATEGORY_REGEX.test(normCat)) return true;
  if (UNSAFE_CATEGORY_REGEX.test(normCat)) return false;
  return SAFE_KIDS_CHANNEL_REGEX.test(normName);
}

export function isKidsMovie(m: VodItem): boolean {
  if (isBlockedForKids(m.name, m.categoryName, m.plot)) return false;
  const normCat = normalizeText(m.categoryName);
  const normName = normalizeText(m.name);

  // Explicit dedicated kids category wins (as long as not mixed/unsafe)
  if (SAFE_KIDS_CATEGORY_REGEX.test(normCat) && !UNSAFE_CATEGORY_REGEX.test(normCat)) {
    return true;
  }

  // Never pull random items out of explicit adult/horror/action/mixed-streaming categories unless exact safe franchise
  if (/\b(adulto|adult|xxx|terror|horror|suspense|crime|policial|guerra|acao|action)\b/i.test(normCat)) {
    return false;
  }

  return SAFE_KIDS_FRANCHISE_REGEX.test(normName);
}

export function isKidsSeries(s: SeriesItem): boolean {
  if (isBlockedForKids(s.name, s.categoryName, `${s.genre || ''} ${s.plot || ''}`)) return false;
  const normCat = normalizeText(s.categoryName);
  const normName = normalizeText(s.name);

  if (SAFE_KIDS_CATEGORY_REGEX.test(normCat) && !UNSAFE_CATEGORY_REGEX.test(normCat)) {
    return true;
  }

  if (/\b(adulto|adult|xxx|terror|horror|suspense|crime|policial|guerra|acao|action|dorama|novela)\b/i.test(normCat)) {
    return false;
  }

  return SAFE_KIDS_FRANCHISE_REGEX.test(normName);
}

export function filterKidsCatalog(
  channels: LiveChannel[],
  movies: VodItem[],
  series: SeriesItem[]
) {
  return {
    kidsChannels: channels.filter(isKidsChannel),
    kidsMovies: movies.filter(isKidsMovie),
    kidsSeries: series.filter(isKidsSeries),
  };
}
