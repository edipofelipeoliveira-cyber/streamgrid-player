# DESIGN.md — VISTUNO Smart TV OS (v2.0)

> **Regra de grafia:** A marca é sempre **VISTUNO** (caixa alta, sem acento, exatamente 7 letras). Nunca escrever o nome da marca dentro do ícone do aplicativo.

## 1. Visual Theme & Atmosphere
- **Posicionamento:** Plataforma internacional de entretenimento audiovisual (Smart TV, Android TV, TV Box e mobile), com acabamento de produto maduro — sem estética gamer, cyberpunk ou IPTV genérico.
- **Referência de arquitetura:** Híbrido de *10-foot UI* (Google TV + Netflix + Prime Video): navegação lateral estreita recolhida por padrão, *hero* *full-bleed* com esmaecimento direcional e diversidade fotográfica real entre capas.
- **Foco de TV:** Apenas **um elemento** recebe foco ativo por vez (sem *neon glow*, sem bordas em todos os cartões e sem barras superiores poluídas).

## 2. Color Palette & Roles
| Token | Hex / Valor | Papel na Interface |
| :--- | :--- | :--- |
| `--bg-canvas` | `#080D16` | Canvas principal da TV e *fade* do *hero* |
| `--bg-surface` | `#101827` | *Midnight Navy*: trilho lateral, superfícies estruturais e ícone do app |
| `--bg-elevated` | `#172235` | Cartões secundários, modais e estados de apoio |
| `--accent-primary` | `#25DCC3` | *Electric Turquoise*: CTA primário, anel de foco ativo e indicador lateral de rota |
| `--accent-secondary` | `#477CF5` | *Digital Blue*: gradiente técnico complementar do símbolo e detalhes de navegação |
| `--accent-live` | `#E5484D` | Indicador funcional exclusivo para transmissões `AO VIVO` |
| `--text-primary` | `#F4F7FB` | *Cloud White*: título do *hero*, títulos de trilho e ícones ativos |
| `--text-secondary` | `#8996A8` | *Slate Gray*: sinopses, metadados e itens inativos |
| `--border-subtle` | `rgba(244, 247, 251, 0.10)` | Contorno discreto de botões secundários e divisores |

## 3. Typography Rules
- **Família principal:** `Plus Jakarta Sans` (fallback `Manrope`).
- **Números:** `font-variant-numeric: tabular-nums` em anos, temporadas, horários e minutos restantes.
- **Escala:** Eyebrow `12px` uppercase (`0.14em`), Hero Title `56px` (`-0.025em`), Seções `20px` (`600`), Legenda do card `15px` (`600`) + subtítulo `13px` (`#8996A8`) sempre abaixo da miniatura.

## 4. Focus & Elevation
- `[data-focusable]` com `transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), outline-color 140ms ease; outline: 2px solid transparent; outline-offset: 4px;`
- `[data-focusable][data-focused="true"]` com `transform: scale(1.04); outline: 2px solid #25DCC3; box-shadow: 0 18px 36px rgba(0, 0, 0, 0.65); z-index: 3;`
- Sem `box-shadow` neon/turquesa e sem texto sobreposto às miniaturas.
