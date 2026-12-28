import React, { useEffect, useState } from 'react';
import {
  Cat,
  Coffee,
  FilmSlate,
  GameController,
  PawPrint,
  Planet,
  Popcorn,
  Robot,
  SoccerBall,
  Sparkle,
} from '@phosphor-icons/react';
import { getAvatarById, getAvatarImageUrl } from '../data/avatars';

interface ProfileAvatarProps {
  avatarId?: string;
  customImageUrl?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showSlotHint?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProfileAvatarProps['size']>, { box: string; icon: number; slot: string }> = {
  xs: { box: 'w-7 h-7 rounded-[7px]', icon: 15, slot: 'text-[8px]' },
  sm: { box: 'w-9 h-9 rounded-[9px]', icon: 19, slot: 'text-[9px]' },
  md: { box: 'w-12 h-12 rounded-[10px]', icon: 24, slot: 'text-[9px]' },
  lg: { box: 'w-20 h-20 rounded-[12px]', icon: 36, slot: 'text-[10px]' },
  xl: { box: 'w-28 h-28 sm:w-36 sm:h-36 rounded-[14px]', icon: 52, slot: 'text-[11px]' },
};

function renderArchetypeIcon(avatarId: string, iconSize: number) {
  switch (avatarId) {
    case 'avatar-01':
      return <FilmSlate size={iconSize} weight="duotone" />;
    case 'avatar-02':
      return <Planet size={iconSize} weight="duotone" />;
    case 'avatar-03':
      return <Popcorn size={iconSize} weight="duotone" />;
    case 'avatar-04':
      return <Coffee size={iconSize} weight="duotone" />;
    case 'avatar-05':
      return <SoccerBall size={iconSize} weight="duotone" />;
    case 'avatar-06':
      return <Robot size={iconSize} weight="duotone" />;
    case 'avatar-07':
      return <PawPrint size={iconSize} weight="duotone" />;
    case 'avatar-08':
      return <Cat size={iconSize} weight="duotone" />;
    case 'avatar-09':
      return <GameController size={iconSize} weight="duotone" />;
    case 'avatar-10':
    default:
      return <Sparkle size={iconSize} weight="duotone" />;
  }
}

/**
 * Renders the user's selected character avatar:
 * 1) Custom uploaded image (if user imported a PNG directly in Settings/Profile editor)
 * 2) Official Nano Banana character asset from `public/avatars/avatar-01.png` .. `avatar-10.png`
 * 3) Crisp themed fallback tile until the 10 PNGs are placed in `public/avatars/`
 */
export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  avatarId,
  customImageUrl,
  name,
  size = 'md',
  showSlotHint = false,
  className = '',
}) => {
  const avatar = getAvatarById(avatarId);
  const src = customImageUrl || getAvatarImageUrl(avatar);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const dim = SIZE_CLASSES[size];

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none flex items-center justify-center border border-white/15 ${dim.box} ${className}`}
      style={{
        background: `linear-gradient(145deg, ${avatar.bgFrom} 0%, ${avatar.bgTo} 100%)`,
      }}
    >
      {!imgFailed ? (
        <img
          src={src}
          alt={name || avatar.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center relative">
          <span style={{ color: avatar.accent }}>{renderArchetypeIcon(avatar.id, dim.icon)}</span>
          {showSlotHint && (
            <span
              className={`absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-[4px] bg-black/55 font-mono font-bold text-white/85 ${dim.slot}`}
            >
              #{avatar.slot}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
