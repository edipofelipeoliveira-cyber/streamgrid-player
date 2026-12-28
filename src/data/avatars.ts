export interface AvatarDefinition {
  id: string;
  slot: string;
  name: string;
  archetype: string;
  file: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
  isKidsFriendly?: boolean;
}

/**
 * 10 curated VISTUNO character avatar slots.
 * Drop the 10 generated PNGs from Nano Banana into `public/avatars/avatar-01.png` .. `avatar-10.png`
 * and they automatically appear across the Netflix-style profile gate, sidebar, drawer, and settings.
 */
export const AVATAR_CATALOG: AvatarDefinition[] = [
  {
    id: 'avatar-01',
    slot: '01',
    name: 'Kael',
    archetype: 'Cinéfilo Noturno',
    file: 'avatar-01.png',
    bgFrom: '#0F2537',
    bgTo: '#14495C',
    accent: '#25DCC3',
  },
  {
    id: 'avatar-02',
    slot: '02',
    name: 'Nova',
    archetype: 'Exploradora Sci-Fi',
    file: 'avatar-02.png',
    bgFrom: '#101D3D',
    bgTo: '#1E3A8A',
    accent: '#38BDF8',
  },
  {
    id: 'avatar-03',
    slot: '03',
    name: 'Pipoca',
    archetype: 'Mascote Cinema',
    file: 'avatar-03.png',
    bgFrom: '#3B111A',
    bgTo: '#7C1D2E',
    accent: '#FBBF24',
    isKidsFriendly: true,
  },
  {
    id: 'avatar-04',
    slot: '04',
    name: 'Kira',
    archetype: 'Maratonista Cozy',
    file: 'avatar-04.png',
    bgFrom: '#23163B',
    bgTo: '#4C2882',
    accent: '#C084FC',
  },
  {
    id: 'avatar-05',
    slot: '05',
    name: 'Blitz',
    archetype: 'Esportes ao Vivo',
    file: 'avatar-05.png',
    bgFrom: '#331214',
    bgTo: '#881B24',
    accent: '#FB7185',
  },
  {
    id: 'avatar-06',
    slot: '06',
    name: 'Lumi',
    archetype: 'Robô Kids',
    file: 'avatar-06.png',
    bgFrom: '#0C2D36',
    bgTo: '#0E7490',
    accent: '#25DCC3',
    isKidsFriendly: true,
  },
  {
    id: 'avatar-07',
    slot: '07',
    name: 'Rex',
    archetype: 'Dino Aventureiro',
    file: 'avatar-07.png',
    bgFrom: '#0D2E20',
    bgTo: '#166534',
    accent: '#4ADE80',
    isKidsFriendly: true,
  },
  {
    id: 'avatar-08',
    slot: '08',
    name: 'Zeca',
    archetype: 'Gato de Sofá',
    file: 'avatar-08.png',
    bgFrom: '#2B1F0F',
    bgTo: '#784812',
    accent: '#F59E0B',
    isKidsFriendly: true,
  },
  {
    id: 'avatar-09',
    slot: '09',
    name: 'Orion',
    archetype: 'Gamer Minimal',
    file: 'avatar-09.png',
    bgFrom: '#12182B',
    bgTo: '#2A3366',
    accent: '#818CF8',
  },
  {
    id: 'avatar-10',
    slot: '10',
    name: 'Luna',
    archetype: 'Fantasia & Magia',
    file: 'avatar-10.png',
    bgFrom: '#2E1437',
    bgTo: '#6B21A8',
    accent: '#F472B6',
  },
];

export function getAvatarById(avatarId?: string): AvatarDefinition {
  return AVATAR_CATALOG.find((a) => a.id === avatarId) || AVATAR_CATALOG[0];
}

export function getAvatarImageUrl(avatar: AvatarDefinition): string {
  const envBase = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  const base = envBase.replace(/\/+$/, '');
  return `${base}/avatars/${avatar.file}`;
}
