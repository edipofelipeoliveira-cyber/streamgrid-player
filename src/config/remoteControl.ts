/**
 * VISTUNO Universal TV Remote Control Standardization & Remapping Registry
 *
 * Normalizes physical remote control key codes across:
 * - Android TV / Google TV / Mi Box / Fire TV / Generic TV Boxes
 * - Samsung Tizen TV & LG webOS Smart TVs
 * - Desktop PC keyboards (for testing & HTPC usage)
 *
 * Also supports per-user custom button remapping ("Aprender Botão") and
 * configurable Press-and-Hold ("Clique e Segure OK / Enter") duration.
 */

export type RemoteActionId =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'ok'
  | 'back'
  | 'contextMenu'
  | 'home'
  | 'search'
  | 'favorites'
  | 'channelUp'
  | 'channelDown';

export interface RemoteKeyBinding {
  key?: string;
  code?: string;
  keyCode?: number;
  label: string;
}

export interface RemoteControlConfig {
  enableLongPress: boolean;
  /** Hold threshold in ms for OK / Enter long-press (800 | 1500 | 3000) */
  longPressDurationMs: number;
  customBindings: Partial<Record<RemoteActionId, RemoteKeyBinding>>;
}

export interface RemoteActionMeta {
  id: RemoteActionId;
  label: string;
  description: string;
  defaultLabel: string;
  category: 'navigation' | 'shortcuts';
}

export const REMOTE_ACTIONS_META: RemoteActionMeta[] = [
  {
    id: 'ok',
    label: 'OK / Selecionar (e Segurar)',
    description: 'Clique curto abre o item; clique e segure abre o menu rápido de opções.',
    defaultLabel: 'Enter / OK Central (23)',
    category: 'navigation',
  },
  {
    id: 'back',
    label: 'Voltar / Fechar',
    description: 'Fecha modais, recolhe categorias ou volta para a tela anterior.',
    defaultLabel: 'Voltar (4 / 461 / 10009) / Esc',
    category: 'navigation',
  },
  {
    id: 'contextMenu',
    label: 'Menu de Opções Rápido',
    description: 'Abre imediatamente o menu de favoritos, trailer e detalhes do card focado.',
    defaultLabel: 'Menu (82) / Info (165) / Tecla M',
    category: 'shortcuts',
  },
  {
    id: 'home',
    label: 'Ir para Início',
    description: 'Atalho direto para a tela inicial do VISTUNO.',
    defaultLabel: 'Home / Tecla F1',
    category: 'shortcuts',
  },
  {
    id: 'search',
    label: 'Abrir Busca Global',
    description: 'Abre a busca unificada de filmes, séries e canais.',
    defaultLabel: 'Search (84) / Tecla / ou F3',
    category: 'shortcuts',
  },
  {
    id: 'favorites',
    label: 'Abrir Minha Lista',
    description: 'Vai direto para seus favoritos e histórico.',
    defaultLabel: 'Botão Verde (404 / 184) / Tecla B',
    category: 'shortcuts',
  },
  {
    id: 'channelUp',
    label: 'Canal Próximo (CH+)',
    description: 'Avança para o próximo canal quando assistindo TV ao Vivo.',
    defaultLabel: 'CH+ (166 / 427) / PageUp',
    category: 'shortcuts',
  },
  {
    id: 'channelDown',
    label: 'Canal Anterior (CH-)',
    description: 'Volta para o canal anterior quando assistindo TV ao Vivo.',
    defaultLabel: 'CH- (167 / 428) / PageDown',
    category: 'shortcuts',
  },
  {
    id: 'up',
    label: 'Direcional Cima',
    description: 'Move o foco para cima.',
    defaultLabel: 'Seta Cima / D-Pad Up (19)',
    category: 'navigation',
  },
  {
    id: 'down',
    label: 'Direcional Baixo',
    description: 'Move o foco para baixo.',
    defaultLabel: 'Seta Baixo / D-Pad Down (20)',
    category: 'navigation',
  },
  {
    id: 'left',
    label: 'Direcional Esquerda',
    description: 'Move o foco para a esquerda ou abre categorias/menu.',
    defaultLabel: 'Seta Esquerda / D-Pad Left (21)',
    category: 'navigation',
  },
  {
    id: 'right',
    label: 'Direcional Direita',
    description: 'Move o foco para a direita.',
    defaultLabel: 'Seta Direita / D-Pad Right (22)',
    category: 'navigation',
  },
];

export const DEFAULT_REMOTE_CONFIG: RemoteControlConfig = {
  enableLongPress: true,
  longPressDurationMs: 1500,
  customBindings: {},
};

const STORAGE_KEY = 'vistuno_remote_control_v1';

let cachedConfig: RemoteControlConfig | null = null;
let captureModeActive = false;

export function setRemoteCaptureMode(active: boolean): void {
  captureModeActive = active;
}

export function isRemoteCaptureMode(): boolean {
  return captureModeActive;
}

export function loadRemoteControlConfig(): RemoteControlConfig {
  if (cachedConfig) return cachedConfig;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RemoteControlConfig>;
      cachedConfig = {
        enableLongPress: parsed.enableLongPress !== false,
        longPressDurationMs:
          parsed.longPressDurationMs === 800 ||
          parsed.longPressDurationMs === 1500 ||
          parsed.longPressDurationMs === 3000
            ? parsed.longPressDurationMs
            : 1500,
        customBindings:
          parsed.customBindings && typeof parsed.customBindings === 'object'
            ? parsed.customBindings
            : {},
      };
      return cachedConfig;
    }
  } catch {
    // ignore storage errors
  }
  cachedConfig = { ...DEFAULT_REMOTE_CONFIG, customBindings: {} };
  return cachedConfig;
}

export function saveRemoteControlConfig(config: RemoteControlConfig): void {
  cachedConfig = config;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent('vistuno:remote-config-changed', { detail: config }));
}

export function formatCapturedKeyLabel(e: Pick<KeyboardEvent, 'key' | 'code' | 'keyCode'>): string {
  const key = e.key || '';
  const code = e.code || '';
  const kc = e.keyCode || 0;

  if (kc === 23) return 'OK Central (DPAD 23)';
  if (kc === 82 || key === 'ContextMenu' || key === 'Menu') return `Botão Menu (${kc || 'Menu'})`;
  if (kc === 165 || kc === 457 || key === 'Info') return `Botão Info (${kc || 'Info'})`;
  if (kc === 4 || kc === 461 || kc === 10009) return `Botão Voltar TV (${kc})`;
  if (kc === 166 || kc === 427 || key === 'ChannelUp') return `Canal + (${kc || 'CH+'})`;
  if (kc === 167 || kc === 428 || key === 'ChannelDown') return `Canal - (${kc || 'CH-'})`;
  if (kc === 403 || kc === 183 || key === 'ColorF0Red') return 'Botão Vermelho TV';
  if (kc === 404 || kc === 184 || key === 'ColorF1Green') return 'Botão Verde TV';
  if (kc === 405 || kc === 185 || key === 'ColorF2Yellow') return 'Botão Amarelo TV';
  if (kc === 406 || kc === 186 || key === 'ColorF3Blue') return 'Botão Azul TV';
  if (key === ' ') return 'Barra de Espaço';
  if (key === 'Enter' || key === 'NumpadEnter') return 'Enter / OK';
  if (key === 'Escape') return 'Escape (Esc)';
  if (key && key !== 'Unidentified' && key.length === 1) return `Tecla "${key.toUpperCase()}" (${kc})`;
  if (key && key !== 'Unidentified') return `${key}${kc ? ` (${kc})` : ''}`;
  if (code) return `${code}${kc ? ` (${kc})` : ''}`;
  return `Código ${kc}`;
}

export function createBindingFromEvent(e: KeyboardEvent): RemoteKeyBinding {
  return {
    key: e.key && e.key !== 'Unidentified' ? e.key : undefined,
    code: e.code || undefined,
    keyCode: e.keyCode || e.which || undefined,
    label: formatCapturedKeyLabel(e),
  };
}

function matchesCustomBinding(binding: RemoteKeyBinding, e: KeyboardEvent): boolean {
  const kc = e.keyCode || e.which || 0;
  if (binding.code && e.code && binding.code === e.code) return true;
  if (
    binding.key &&
    e.key &&
    binding.key !== 'Unidentified' &&
    binding.key.toLowerCase() === e.key.toLowerCase()
  ) {
    return true;
  }
  if (binding.keyCode && kc && binding.keyCode === kc) return true;
  return false;
}

/**
 * Resolves ANY keyboard / Smart TV / Android TV / Fire TV / Tizen / webOS key event
 * into a canonical VISTUNO RemoteActionId.
 * Custom user bindings ALWAYS take priority over built-in multi-brand defaults.
 */
export function resolveRemoteAction(
  e: KeyboardEvent,
  inTextInput: boolean,
  config: RemoteControlConfig = loadRemoteControlConfig()
): RemoteActionId | null {
  const key = e.key || '';
  const kc = e.keyCode || e.which || 0;

  // 1. Check user custom button remappings first (skip single-letter shortcuts while typing inside an input)
  for (const [actionId, binding] of Object.entries(config.customBindings) as [
    RemoteActionId,
    RemoteKeyBinding | undefined,
  ][]) {
    if (!binding) continue;
    if (
      inTextInput &&
      key.length === 1 &&
      !e.ctrlKey &&
      !e.altKey &&
      actionId !== 'back' &&
      actionId !== 'ok'
    ) {
      continue;
    }
    if (matchesCustomBinding(binding, e)) {
      return actionId;
    }
  }

  // 2. Built-in Universal Multi-Brand Smart TV + PC Defaults
  // Back (Android TV 4, LG webOS 461, Samsung Tizen 10009, Escape, Backspace outside input)
  if (
    key === 'Escape' ||
    key === 'BrowserBack' ||
    key === 'GoBack' ||
    key === 'XF86Back' ||
    kc === 4 ||
    kc === 461 ||
    kc === 10009 ||
    (key === 'Backspace' && !inTextInput)
  ) {
    return 'back';
  }

  // D-Pad Directions (Standard Keyboard + Android TV DPAD keyCodes 19..22)
  if (key === 'ArrowUp' || kc === 19 || kc === 38) return 'up';
  if (key === 'ArrowDown' || kc === 20 || kc === 40) return 'down';
  if (key === 'ArrowLeft' || kc === 21 || kc === 37) return 'left';
  if (key === 'ArrowRight' || kc === 22 || kc === 39) return 'right';

  // OK / Select (Enter, NumpadEnter, Select, Android DPAD_CENTER 23, Android ENTER 66)
  if (key === 'Enter' || key === 'NumpadEnter' || key === 'Select' || kc === 23 || kc === 66) {
    return 'ok';
  }

  // Context Menu / Options (Menu 82, Info 165/457, ContextMenu, F2, or 'm' outside text input)
  if (
    key === 'ContextMenu' ||
    key === 'Menu' ||
    key === 'Info' ||
    key === 'F2' ||
    kc === 82 ||
    kc === 165 ||
    kc === 457 ||
    (!inTextInput && (key === 'm' || key === 'M'))
  ) {
    return 'contextMenu';
  }

  // Channel Up / Down (Android 166/167, Tizen/webOS 427/428, PageUp/PageDown)
  if (key === 'ChannelUp' || key === 'PageUp' || kc === 166 || kc === 427) {
    return 'channelUp';
  }
  if (key === 'ChannelDown' || key === 'PageDown' || kc === 167 || kc === 428) {
    return 'channelDown';
  }

  // Global Quick Shortcuts (disabled while typing inside text inputs)
  if (!inTextInput) {
    if (key === 'F1' || key === 'BrowserHome' || kc === 172) {
      return 'home';
    }
    if (key === 'Search' || key === 'BrowserSearch' || key === 'F3' || key === '/' || kc === 84) {
      return 'search';
    }
    if (key === 'ColorF1Green' || kc === 404 || kc === 184 || key === 'b' || key === 'B') {
      return 'favorites';
    }
  }

  return null;
}
