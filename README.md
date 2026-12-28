# VISTUNO — Entretenimento Digital (Web / PWA / Android TV)

Player independente, limpo e sem anúncios para organização e reprodução de listas de transmissão fornecidas pelo próprio usuário, projetado com foco em **Smart TV (Android TV / Google TV)**, **Desktop** e **Mobile**.

> **Aviso Legal:** O **VISTUNO** é exclusivamente um reprodutor de mídia (*bring-your-own-playlist*). O aplicativo **não** fornece, hospeda, inclui nem comercializa canais, filmes, séries ou assinaturas. O modo demonstração utiliza exclusivamente streams públicos e abertos.

---

## Principais Funcionalidades

- **3 Modos de Entrada prontos para uso:**
  1. **API Xtream Codes:** URL do servidor + usuário + senha (canais ao vivo, filmes, séries, episódios e EPG), com suporte a edição da lista conectada.
  2. **Lista M3U / M3U8 + XMLTV EPG:** via URL direta ou importação de arquivo local.
  3. **Modo Demonstração:** 1 clique para explorar toda a interface com streams públicos.
- **Início Full-Bleed Personalizável:** carrossel cinematográfico com rotação diária automática (24h), enriquecimento de metadados/artes HD e gaveta **Seções** para exibir/reordenar os blocos da página inicial.
- **Perfis estilo Streaming (até 3 perfis):** cada perfil mantém histórico, favoritos, buscas, tema, cores e preferências 100% isolados, com 10 avatares exclusivos e PIN opcional por perfil.
- **VISTUNO KIDS + Controle Parental Global:** ambiente infantil independente com filtro rigoroso por categorias infantis, histórico totalmente separado dos perfis adultos, trava por PIN e aviso de ciência salvo em cookies.
- **TV ao Vivo, Filmes, Séries & Multi-Tela:** guia EPG com barra de progresso, botão **Recall**, agrupamento inteligente de versões (`[4K]`, `[FHD]`, `[L]`), player com opção de reprodutor externo e **Multi-Tela** (até 4 canais simultâneos).
- **Personalização Total & SFX de Navegação:** barra flutuante (lateral ou superior), temas prontos + estúdio de cores personalizadas (com modo `Personalizado` automático), 3 estilos e velocidades de transição entre telas e efeitos sonoros táteis (SFX) com opção de ligar/desligar e ajuste de volume.

---

## Como rodar localmente

```bash
npm install
npm run dev
```

Build de produção:

```bash
npm run build
```

---

## Atalhos de Teclado / Controle TV

| Tecla | Ação |
| :--- | :--- |
| `/` | Abrir busca rápida |
| `Setas` + `Enter` | Navegação D-Pad (Smart TV) |
| `R` | Voltar ao canal anterior (Recall) |
| `F` | Alternar tela cheia no player |
| `↑` / `↓` | Trocar canal em tela cheia |
| `Esc` / `Voltar` | Fechar player, modal ou voltar tela |
