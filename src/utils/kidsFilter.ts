import type { LiveChannel, SeriesItem, VodItem } from '../types/media';
import {
  buildKidsCategoryKey,
  type KidsCategoryOverrides,
  type KidsFilterLevel,
} from '../config/kidsThemeAssets';
import { normalizeText } from './dedupe';

/**
 * MAXIMUM-STRICTNESS KIDS SAFETY FILTER
 *
 * Philosophy: "Better to show fewer titles than allow ANY non-kids movie/show to slip through."
 *
 * Strategy:
 * 1) Hard Blocklist (title + category + genre + plot, word-boundary) ALWAYS rejects any item with
 *    adult, horror, violence, weapons, dark fantasy, thriller, adult romance, mature anime, or +12/+14/+16/+18 cues.
 * 2) Category-First Gate for Movies & Series:
 *    - ONLY items inside unmistakably dedicated Kids categories ("Infantil", "Kids", "Desenhos", "Pixar", etc.)
 *      that do NOT contain any unsafe/mixed hub words ("Terror", "Ação", "Romance", "Disney+", "Netflix", "Animes"...)
 *      are admitted.
 *    - Loose single-word title matching ("encanto", "valente", "cinderela", "branca de neve", etc.) is
 *      COMPLETELY REMOVED so adult/horror/romance movies sharing fairy-tale words can NEVER leak in.
 * 3) Ultra-Safe Preschool Fallback (ONLY if a playlist has ZERO dedicated Kids folders):
 *    - Exclusively unmistakable multi-word preschool franchises (e.g. "Peppa Pig", "Patrulha Canina",
 *      "Galinha Pintadinha", "Mundo Bita", "Turma da Mônica", "Bluey", "CoComelon").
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
      'sedutor',
      'sedutora',
      'sensual',
      'prazer',
      'orgasmo',
      // Horror / Dark Fantasy / Supernatural / Gore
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
      'maldito',
      'maldita',
      'macabro',
      'pesadelo',
      'psicopata',
      'psicologico',
      'canibal',
      'massacre',
      'chacina',
      'cemiterio',
      'tumulo',
      'cadaver',
      'autopsia',
      'caveira',
      'caveiras',
      'cranio',
      'morte',
      'morto',
      'morta',
      'mortos',
      'inferno',
      'hell',
      'sombrio',
      'sombria',
      'trevas',
      'escuridao',
      'pecado',
      'assombrado',
      'assombracao',
      'possessao',
      'possuido',
      'sobrenatural',
      'vampiro',
      'vampiros',
      'lobisomem',
      'bruxa',
      'bruxas',
      'cacador',
      'cacadora',
      'cacadores',
      'quebrado',
      'sereia',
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
      // Crime / Violence / Weapons / War / Drugs
      'crime',
      'criminal',
      'policial',
      'detetive',
      'investigacao',
      'guerra',
      'war',
      'batalha',
      'guerreiro',
      'guerreira',
      'arma',
      'armas',
      'pistola',
      'revolver',
      'tiro',
      'tiroteio',
      'sniper',
      'atirador',
      'machado',
      'espada',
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
      'vingador',
      'mercenario',
      'mercenarios',
      'combate',
      'ufc',
      'mma',
      'boxe',
      'luta livre',
      'aposta',
      'cassino',
      // Adult/Teen Romance & Drama cues
      'romance',
      'romantico',
      'romantica',
      'paixao',
      'apaixonado',
      'apaixonada',
      'namoro',
      'namorado',
      'namorada',
      'casamento',
      'divorcio',
      'traicao',
      'amante',
      'drama',
      'novela',
      'novelas',
      'dorama',
      'doramas',
      'k drama',
      'stand up',
      // Adult animation & mature franchises that often sit inside "Animação" or mixed folders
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
      'dragon ball z',
      'cavaleiros do zodiaco',
      'evangelion',
      'fullmetal alchemist',
    ].join('|') +
    ')\\b',
  'i'
);

const RAW_SYMBOL_BLOCK_REGEX = /(\+18|18\+|\+16|16\+|\+14|14\+|xxx|x{3,}|proibid[oa]|\badult|\bporn)/i;

/**
 * Categories that are adult, violent, mixed streaming hubs, or general genres.
 * Even if a category mixes words, ANY match here disqualifies the category from being trusted as Kids.
 */
const UNSAFE_CATEGORY_REGEX =
  /\b(adulto|adultos|adult|xxx|terror|horror|suspense|thriller|crime|policial|acao|action|guerra|war|drama|romance|faroeste|western|documentario|esporte|esportes|sports|futebol|ufc|lutas|noticias|news|jornalismo|novela|novelas|dorama|doramas|reality|religioso|religiao|musica|shows|stand up|star\+|star plus|disney\+|disney plus|netflix|prime video|amazon|hbo|max|apple tv|paramount|globoplay|telecine|premiere|combate|lancamento|lancamentos|cinema|legendado|legendados|nacional|nacionais|classicos do cinema|animes|anime|comedia|fantasia|aventura|ficcao|sci fi)\b/i;

/**
 * Unmistakable dedicated Kids category names.
 * Note: generic "Animação" alone is NOT enough because IPTV providers mix adult anime/South Park/Sausage Party in it.
 * Only explicit Kids / Infantil / Desenhos / Preschool studio categories qualify!
 */
const SAFE_KIDS_CATEGORY_REGEX =
  /\b(infantil|infantis|kids|crianca|criancas|desenhos|desenho animado|desenhos animados|animacao infantil|animacoes infantis|filmes infantis|series infantis|canais infantis|disney junior|disney jr|pixar|dreamworks|gloob|gloobinho|discovery kids|nick jr|nickjr|cartoon network|cartoonito|boomerang|baby tv|babytv|zoo moo|zoomoo|tv ra tim bum|ratimbum|tooncast|galinha pintadinha|mundo bita|turma da monica|patrulha canina|peppa pig)\b/i;

/**
 * Verified dedicated Kids Live TV channel names.
 */
const SAFE_KIDS_CHANNEL_REGEX =
  /\b(gloob|gloobinho|discovery kids|cartoon network|cartoonito|boomerang|nick jr|nickjr|nickelodeon|disney junior|disney jr|disney channel|baby tv|babytv|zoo moo|zoomoo|tv ra tim bum|ra tim bum|ratimbum|tooncast|dreamworks|lulli|kidsa|novo tempo kids|kids novo tempo|nt kids|smilinguido)\b/i;

/**
 * Dedicated Biblical Kids Cartoons detector (categories & unmistakable kid-friendly franchises).
 * ALWAYS paired with `isBlockedForKids()` so adult/violent biblical epics can NEVER leak in.
 */
const SAFE_BIBLICAL_KIDS_CATEGORY_REGEX =
  /\b(desenhos? biblicos?|biblico infantil|biblicos? infantis|infantil biblico|kids biblico|biblia infantil|historias da biblia|gospel infantil|evangelico infantil|cristao infantil|cristaos infantis)\b/i;

const BIBLICAL_KIDS_TITLE_REGEX = new RegExp(
  '\\b(' +
    [
      'superbook',
      'superlivro',
      'midinho',
      'smilinguido',
      '3 palavrinhas',
      'tres palavrinhas',
      'turma do cristaozinho',
      'cristaozinho',
      'criancas diante do trono',
      'turminha da graca',
      'turminha querubim',
      'os vegetais',
      'veggietales',
      'veggie tales',
      'arca de noe',
      'noah s ark',
      'noahs ark',
      'principe do egito',
      'prince of egypt',
      'jose o rei dos sonhos',
      'jose do egito',
      'davi e golias',
      'david and goliath',
      'jonas e a baleia',
      'jonas um filme dos vegetais',
      'daniel na cova dos leoes',
      'a estrela de belem',
      'estrela de belem',
      'o pequeno principe de belem',
      'historias da biblia',
      'biblia infantil',
      'biblia para criancas',
      'desenho biblico',
      'desenhos biblicos',
      'pequenos herois da biblia',
      'herois da fe infantil',
      'amiguinhos de deus',
      'turma da biblia',
      'jesus para criancas',
      'parabolas de jesus',
      'moises e os dez mandamentos infantil',
      'o rei dos reis animacao',
      'a criacao do mundo infantil',
      'ester a rainha',
      'mig e meg',
      'bento e toto',
      'reino kids',
      'nt kids',
      'novo tempo kids',
      'patati patata gospel',
      'aline barros e cia',
      'radical kids',
      'minha vida e uma viagem',
    ].join('|') +
    ')\\b',
  'i'
);

const BIBLICAL_KIDS_HINT_IN_KIDS_CATALOG_REGEX =
  /\b(biblia|biblico|biblica|biblicos|biblicas|noe|moises|davi|golias|jonas|daniel|ester|abraao|salomao|jesus|belem|evangelico|gospel|cristao|cristaozinho|salmos|parabolas|anjo|anjos|criacao|milagres|arca)\b/i;

/**
 * EXCLUSIVELY 100% unambiguous multi-word preschool/child titles.
 * Used ONLY as an emergency fallback if the entire playlist has ZERO dedicated Kids folders.
 * ZERO single ambiguous words (no "encanto", "valente", "cinderela", "branca de neve", "frozen", "rio", etc.).
 */
const ULTRA_SAFE_PRESCHOOL_FALLBACK_REGEX = new RegExp(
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
      'ursinho pooh',
      'winnie the pooh',
      'a casa do mickey',
      'bubu e as corujinhas',
      'palavra cantada',
      '3 palavrinhas',
      'castelo ra tim bum',
      'cocorico',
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

export function isVerifiedKidsCategory(categoryName: string): boolean {
  const normCat = normalizeText(categoryName);
  if (!normCat) return false;
  if (SAFE_BIBLICAL_KIDS_CATEGORY_REGEX.test(normCat)) return true;
  if (UNSAFE_CATEGORY_REGEX.test(normCat)) return false;
  return SAFE_KIDS_CATEGORY_REGEX.test(normCat);
}

/**
 * Identifies kid-safe Biblical cartoons.
 * - Strictly requires passing `isBlockedForKids()` (blocks horror, gore, passion violence, adult drama).
 * - Matches either dedicated Biblical Kids categories, unmistakable biblical cartoon franchises,
 *   OR biblical cues inside an already-verified Kids item.
 */
export function isBiblicalKidsItem(
  name: string,
  categoryName: string,
  extraMeta?: string,
  alreadyVerifiedKids = false
): boolean {
  if (isBlockedForKids(name, categoryName, extraMeta)) return false;
  const normCat = normalizeText(categoryName);
  const normName = normalizeText(name);
  const normAll = normalizeText(`${name} ${categoryName} ${extraMeta || ''}`);

  if (SAFE_BIBLICAL_KIDS_CATEGORY_REGEX.test(normCat)) return true;
  if (BIBLICAL_KIDS_TITLE_REGEX.test(normName)) return true;
  if (alreadyVerifiedKids && BIBLICAL_KIDS_HINT_IN_KIDS_CATALOG_REGEX.test(normAll)) return true;
  return false;
}

export function isKidsChannel(ch: LiveChannel): boolean {
  if (ch.isAdult) return false;
  if (isBlockedForKids(ch.name, ch.categoryName)) return false;
  const normCat = normalizeText(ch.categoryName);
  const normName = normalizeText(ch.name);

  if (UNSAFE_CATEGORY_REGEX.test(normCat)) return false;
  if (SAFE_KIDS_CATEGORY_REGEX.test(normCat)) return true;
  return SAFE_KIDS_CHANNEL_REGEX.test(normName);
}

/**
 * Categories accepted in MODERADO level (safe Animation, Family, Pixar/Disney/DreamWorks)
 */
const MODERATE_SAFE_CATEGORY_REGEX =
  /\b(infantil|infantis|kids|crianca|criancas|desenhos?|animac[ao]o|animacoes|animation|familia|family|infantojuvenil|pixar|dreamworks|illumination|disney junior|disney jr|disney|gloob|gloobinho|discovery kids|nick jr|nickjr|cartoon network|cartoonito|boomerang|baby tv|babytv|zoo moo|zoomoo|tv ra tim bum|ratimbum|tooncast)\b/i;

const MODERATE_UNSAFE_CATEGORY_REGEX =
  /\b(adulto|adultos|adult|xxx|terror|horror|suspense|thriller|crime|policial|acao|action|guerra|war|drama|romance|faroeste|western|documentario|esporte|esportes|sports|futebol|ufc|lutas|noticias|news|jornalismo|novela|novelas|dorama|doramas|reality|religioso|religiao|stand up|premiere|combate|animes|anime)\b/i;

/**
 * Categories accepted in LEVE (Amplo Seguro) level — broad family-safe adventures, fantasy, comedies & hubs
 * (ALWAYS still filtered by `isBlockedForKids()` so adult/+18/horror/crime/gore/mature anime NEVER slip in!)
 */
const BROAD_SAFE_CATEGORY_REGEX =
  /\b(infantil|infantis|kids|crianca|criancas|desenhos?|animac[ao]o|animacoes|animation|familia|family|infantojuvenil|aventura|adventure|fantasia|fantasy|comedia|comedy|musical|disney|pixar|dreamworks|illumination|nickelodeon|cartoon|gloob|discovery kids|super heroi|herois|marvel|dc)\b/i;

const BROAD_UNSAFE_CATEGORY_REGEX =
  /\b(adulto|adultos|adult|xxx|terror|horror|suspense|thriller|crime|policial|guerra|war|drama|romance|faroeste|western|esporte|esportes|sports|futebol|ufc|lutas|noticias|news|jornalismo|novela|novelas|dorama|doramas|reality|stand up|premiere|combate|animes|anime)\b/i;

/**
 * Well-known family-safe animation & kids franchises allowed in MODERADO & LEVE even if placed inside
 * generic provider folders like "Lançamentos", "Netflix", "Disney+", "Cinema", etc.
 */
const TRUSTED_FAMILY_FRANCHISES_REGEX = new RegExp(
  '\\b(' +
    [
      'toy story',
      'procurando nemo',
      'procurando dory',
      'monstros s a',
      'monstros sa',
      'universidade monstros',
      'os incriveis',
      'ratatouille',
      'wall e',
      'up altas aventuras',
      'divertida mente',
      'viva a vida e uma festa',
      'zootopia',
      'frozen',
      'moana',
      'encanto',
      'enrolados',
      'detona ralph',
      'wifi ralph',
      'operacao big hero',
      'elementos',
      'wish o poder dos desejos',
      'luca',
      'soul',
      'red crescer e uma fera',
      'shrek',
      'gato de botas',
      'madagascar',
      'os pinguins de madagascar',
      'kung fu panda',
      'como treinar o seu dragao',
      'trolls',
      'os croods',
      'o poderoso chefinho',
      'meu malvado favorito',
      'minions',
      'pets a vida secreta dos bichos',
      'sing quem canta',
      'a era do gelo',
      'rio 2',
      'rei leao',
      'o rei leao',
      'aladdin',
      'a bela e a fera',
      'a pequena sereia',
      'tarzan',
      'mulan',
      'hercules',
      'lilo e stitch',
      'stitch',
      'pinocchio',
      'pinoquio',
      'peter pan',
      'dumbo',
      'bambi',
      '101 dalmatas',
      'aristogatas',
      'sonic',
      'super mario',
      'mario bros',
      'pokemon',
      'pikachu',
      'garfield',
      'scooby doo',
      'tom e jerry',
      'looney tunes',
      'pernalonga',
      'pica pau',
      'smurfs',
      'os smurfs',
      'barbie',
      'hot wheels',
      'lego movie',
      'uma aventura lego',
      'hotel transilvania',
      'ta chovendo hamburguer',
      'robo selvagem',
      'o robo selvagem',
      'meu amigo totoro',
      'ponyo',
      'o servico de entregas da kiki',
      'chaves',
      'chapolin',
      'sitio do picapau amarelo',
      'castelo ra tim bum',
      'detetives do predio azul',
      'carrossel',
      'chiquititas',
      'turma da monica',
      'peppa pig',
      'patrulha canina',
      'paw patrol',
      'galinha pintadinha',
      'mundo bita',
      'bolofofos',
      'bob esponja',
      'spongebob',
      'bluey',
      'cocomelon',
      'masha e o urso',
      'pocoyo',
      'show da luna',
      'peixonauta',
      'miraculous',
      'ladybug',
      'ben 10',
      'jovens titas em acao',
      'hora de aventura',
      'o incrivel mundo de gumball',
      'gumball',
      'steven universo',
      'gravity falls',
      'phineas e ferb',
      'ursos sem curso',
      'irmao do jorel',
      'alvin e os esquilos',
      'paddington',
      'o pequeno principe',
      'a fantastica fabrica de chocolate',
      'wonka',
      'matilda',
      'jumanji',
      'narnia',
      'harry potter',
      'percy jackson',
      'homem aranha no aranhaverso',
      'aranhaverso',
    ].join('|') +
    ')\\b',
  'i'
);

export function isKidsMovieByLevel(m: VodItem, level: KidsFilterLevel): boolean {
  if (m.isAdult) return false;
  if (isBlockedForKids(m.name, m.categoryName, m.plot)) return false;
  if ((level === 'rigoroso' || level === 'moderado') && /(\+12|12\+|\[12\]|\(12\))/i.test(`${m.name} ${m.categoryName}`)) {
    return false;
  }
  if (isBiblicalKidsItem(m.name, m.categoryName, m.plot, false)) return true;

  if (level === 'rigoroso') {
    return isVerifiedKidsCategory(m.categoryName);
  }

  const normCat = normalizeText(m.categoryName);
  const normName = normalizeText(m.name);

  if (level === 'moderado') {
    if (isVerifiedKidsCategory(m.categoryName)) return true;
    if (!MODERATE_UNSAFE_CATEGORY_REGEX.test(normCat) && MODERATE_SAFE_CATEGORY_REGEX.test(normCat)) {
      return true;
    }
    if (!MODERATE_UNSAFE_CATEGORY_REGEX.test(normCat) && TRUSTED_FAMILY_FRANCHISES_REGEX.test(normName)) {
      return true;
    }
    return false;
  }

  // level === 'leve' (Amplo Seguro)
  if (isVerifiedKidsCategory(m.categoryName)) return true;
  if (BROAD_UNSAFE_CATEGORY_REGEX.test(normCat)) return false;
  if (BROAD_SAFE_CATEGORY_REGEX.test(normCat)) return true;
  if (TRUSTED_FAMILY_FRANCHISES_REGEX.test(normName)) return true;
  // Also allow movies whose plot/title signals clean family/animation cues
  const normPlot = normalizeText(m.plot || '');
  if (/\b(animacao|infantil|criancas|desenho animado|familia|magico|magica|aventura divertida)\b/i.test(normPlot)) {
    return true;
  }
  return false;
}

export function isKidsSeriesByLevel(s: SeriesItem, level: KidsFilterLevel): boolean {
  const extra = `${s.genre || ''} ${s.plot || ''}`;
  if (isBlockedForKids(s.name, s.categoryName, extra)) return false;
  if ((level === 'rigoroso' || level === 'moderado') && /(\+12|12\+|\[12\]|\(12\))/i.test(`${s.name} ${s.categoryName}`)) {
    return false;
  }
  if (isBiblicalKidsItem(s.name, s.categoryName, extra, false)) return true;

  if (level === 'rigoroso') {
    return isVerifiedKidsCategory(s.categoryName);
  }

  const normCat = normalizeText(s.categoryName);
  const normGenre = normalizeText(s.genre || '');
  const normName = normalizeText(s.name);

  if (level === 'moderado') {
    if (isVerifiedKidsCategory(s.categoryName)) return true;
    if (
      !MODERATE_UNSAFE_CATEGORY_REGEX.test(normCat) &&
      !MODERATE_UNSAFE_CATEGORY_REGEX.test(normGenre) &&
      (MODERATE_SAFE_CATEGORY_REGEX.test(normCat) || MODERATE_SAFE_CATEGORY_REGEX.test(normGenre))
    ) {
      return true;
    }
    if (!MODERATE_UNSAFE_CATEGORY_REGEX.test(normCat) && TRUSTED_FAMILY_FRANCHISES_REGEX.test(normName)) {
      return true;
    }
    return false;
  }

  // level === 'leve' (Amplo Seguro)
  if (isVerifiedKidsCategory(s.categoryName)) return true;
  if (BROAD_UNSAFE_CATEGORY_REGEX.test(normCat) || BROAD_UNSAFE_CATEGORY_REGEX.test(normGenre)) {
    return false;
  }
  if (BROAD_SAFE_CATEGORY_REGEX.test(normCat) || BROAD_SAFE_CATEGORY_REGEX.test(normGenre)) {
    return true;
  }
  if (TRUSTED_FAMILY_FRANCHISES_REGEX.test(normName)) return true;
  return false;
}

export function isKidsMovieStrict(m: VodItem): boolean {
  return isKidsMovieByLevel(m, 'rigoroso');
}

export function isKidsSeriesStrict(s: SeriesItem): boolean {
  return isKidsSeriesByLevel(s, 'rigoroso');
}

function isPreschoolFallbackMovie(m: VodItem): boolean {
  if (isBlockedForKids(m.name, m.categoryName, m.plot)) return false;
  const normCat = normalizeText(m.categoryName);
  if (UNSAFE_CATEGORY_REGEX.test(normCat)) return false;
  return ULTRA_SAFE_PRESCHOOL_FALLBACK_REGEX.test(normalizeText(m.name));
}

function isPreschoolFallbackSeries(s: SeriesItem): boolean {
  if (isBlockedForKids(s.name, s.categoryName, `${s.genre || ''} ${s.plot || ''}`)) return false;
  const normCat = normalizeText(s.categoryName);
  if (UNSAFE_CATEGORY_REGEX.test(normCat)) return false;
  return ULTRA_SAFE_PRESCHOOL_FALLBACK_REGEX.test(normalizeText(s.name));
}

/** Hard porn/+18 safety gate that stays active even on manually-approved folders */
export function isHardAdultBlocked(
  name: string,
  categoryName: string,
  isAdultFlag?: boolean
): boolean {
  if (isAdultFlag) return true;
  const raw = `${name} ${categoryName}`;
  return /(\+18|18\+|xxx|x{3,}|\bporno?\b|\badulto?s?\b|\berotic[oa]?\b|\bhentai\b|\bplayboy\b|\bsexy\b|\bputaria\b)/i.test(
    normalizeText(raw)
  ) || RAW_SYMBOL_BLOCK_REGEX.test(raw);
}

export function filterKidsCatalog(
  channels: LiveChannel[],
  movies: VodItem[],
  series: SeriesItem[],
  level: KidsFilterLevel = 'moderado',
  overrides?: KidsCategoryOverrides
) {
  const allowedSet = new Set(overrides?.allowedKeys || []);
  const blockedSet = new Set(overrides?.blockedKeys || []);

  const kidsChannels = channels.filter((ch) => {
    const key = buildKidsCategoryKey('live', ch.categoryName);
    if (blockedSet.has(key)) return false;
    if (allowedSet.has(key)) return !isHardAdultBlocked(ch.name, ch.categoryName, ch.isAdult);
    return isKidsChannel(ch);
  });

  // Filter Kids movies according to selected safety level + parent category overrides
  let kidsMovies = movies.filter((m) => {
    const key = buildKidsCategoryKey('movies', m.categoryName);
    if (blockedSet.has(key)) return false;
    if (allowedSet.has(key)) return !isHardAdultBlocked(m.name, m.categoryName, m.isAdult);
    return isKidsMovieByLevel(m, level);
  });
  // Emergency preschool fallback only if the playlist has ZERO Kids movie matches & no manual overrides
  if (kidsMovies.length === 0 && blockedSet.size === 0 && allowedSet.size === 0) {
    kidsMovies = movies.filter(isPreschoolFallbackMovie);
  }

  // Filter Kids series according to selected safety level + parent category overrides
  let kidsSeries = series.filter((s) => {
    const key = buildKidsCategoryKey('series', s.categoryName);
    if (blockedSet.has(key)) return false;
    if (allowedSet.has(key)) return !isHardAdultBlocked(s.name, s.categoryName);
    return isKidsSeriesByLevel(s, level);
  });
  if (kidsSeries.length === 0 && blockedSet.size === 0 && allowedSet.size === 0) {
    kidsSeries = series.filter(isPreschoolFallbackSeries);
  }

  // Dedicated Biblical Cartoons subset (strictly verified within safe Kids catalog)
  const biblicalMovies = kidsMovies.filter((m) =>
    isBiblicalKidsItem(m.name, m.categoryName, m.plot, true)
  );
  const biblicalSeries = kidsSeries.filter((s) =>
    isBiblicalKidsItem(s.name, s.categoryName, `${s.genre || ''} ${s.plot || ''}`, true)
  );
  const biblicalChannels = kidsChannels.filter((c) =>
    isBiblicalKidsItem(c.name, c.categoryName, undefined, true)
  );

  return {
    kidsChannels,
    kidsMovies,
    kidsSeries,
    biblicalChannels,
    biblicalMovies,
    biblicalSeries,
  };
}

export function getKidsCatalogCountsByLevel(
  channels: LiveChannel[],
  movies: VodItem[],
  series: SeriesItem[],
  overrides?: KidsCategoryOverrides
): Record<KidsFilterLevel, number> {
  const levels: KidsFilterLevel[] = ['rigoroso', 'moderado', 'leve'];
  const out: Record<KidsFilterLevel, number> = { rigoroso: 0, moderado: 0, leve: 0 };
  for (const lvl of levels) {
    const res = filterKidsCatalog(channels, movies, series, lvl, overrides);
    out[lvl] = res.kidsChannels.length + res.kidsMovies.length + res.kidsSeries.length;
  }
  return out;
}
