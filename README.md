# StreamGrid — IPTV & Media Player (Web / PWA)

Player moderno, limpo e sem anúncios para organização e reprodução de listas de transmissão fornecidas pelo próprio usuário.

> **Aviso Legal:** O StreamGrid é exclusivamente um reprodutor de mídia (*bring-your-own-playlist*). O aplicativo **não** fornece, hospeda, inclui nem comercializa canais, filmes, séries ou assinaturas. O modo demonstração utiliza exclusivamente streams abertos e públicos (Blender Foundation / Apple / Mux).

---

## Principais Funcionalidades

- **3 Modos de Entrada prontos para uso:**
  1. **API Xtream Codes:** URL do servidor + usuário + senha (com suporte a canais ao vivo, filmes, séries, episódios e EPG curto).
  2. **Lista M3U / M3U8 + XMLTV EPG:** via URL direta ou upload de arquivo local `.m3u` / `.m3u8` / `.xml`.
  3. **Modo Demonstração:** 1 clique para testar toda a interface com streams públicos e abertos.
- **TV ao Vivo com Preview + Grade EPG:** visualização estilo TV com prévia ao vivo, barra de progresso da programação, botão **Recall** (voltar ao canal anterior) e guia rápido em tela cheia.
- **Agrupamento Inteligente de Versões (`[4K]`, `[FHD]`, `[L]`):** elimina cards duplicados de filmes, agrupando automaticamente variações de qualidade/idioma em um único card com seletor interno.
- **Multi-Tela (Multi-View):** assista de 2 a 4 canais ao mesmo tempo com troca rápida de áudio exclusivo.
- **Busca Global Inteligente:** pesquisa instantânea em canais, filmes e séries tolerante a acentos e pequenos erros de digitação.
- **Personalização & Privacidade:** 8 cores de destaque, cache local em IndexedDB/localStorage (100% client-side, nenhuma credencial sai do seu dispositivo) e atalhos de teclado/controle.

---

## Nota Técnica sobre CORS e Mixed Content (Web)

Quando o player é acessado via **HTTPS** (como no GitHub Pages), navegadores modernos bloqueiam requisições diretas para servidores **HTTP** puros ou servidores sem cabeçalhos **CORS**.

Para contornar isso no navegador:
- Utilize listas/servidores com **HTTPS + CORS habilitado**, **ou**
- Importe um arquivo `.m3u`/`.m3u8` local, **ou**
- Informe a URL de um **CORS Proxy HTTPS** próprio no campo *Opções avançadas*, **ou**
- Execute o player localmente (`npm run dev`).

---

## Como rodar localmente

```bash
npm install
npm run dev
```

Para gerar o build de produção:

```bash
npm run build
```

## Atalhos de Teclado

| Tecla | Ação |
| :--- | :--- |
| `/` | Abrir busca rápida |
| `R` | Voltar ao canal anterior (Recall) |
| `F` | Alternar tela cheia no player |
| `↑` / `↓` | Trocar canal em tela cheia |
| `Esc` | Fechar player ou modal |
