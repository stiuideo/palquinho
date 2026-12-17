# Palquinho — guia para o Claude

Ferramenta pessoal (desktop Windows, Electron + React + TypeScript) para criar visual novels e exportá-las como jogos HTML que rodam no navegador, inclusive no celular.

## Fontes da verdade
- **PRD** (requisitos, decisões e fases): https://claude.ai/artifact/RZfY6wm7xy8j7FuUis8TMC (Claude Doc, projeto `c6eae095-e917-46dc-a187-104e9d2f49d3`). Leia antes de planejar.
- **Protótipo completo** (visão final do editor e do jogo): https://claude.ai/artifact/Wv9GvSUM7kEb41JjtpQqTz (design canvas, slug `f2448a50-cc00-44b1-88ac-82aab4433245`; arquivos `project/Main.dc.html` = editor, `project/Game.dc.html` = jogo).
  - É a referência visual e de comportamento. **Não altere** o protótipo, a não ser por uma decisão nova sobre a visão final. Protótipos de fases intermediárias vão em outra página.
- **Rascunho antigo** (branch `rascunho-antigo`): motor do jogo, leitor de roteiro, exportador, player e editor parcial, feitos antes do protótipo final. 16 testes passando. Reaproveite o que servir; o protótipo e o PRD mandam.

## Regras de escopo
- Desenvolva só o que pertence à fase atual do PRD (hoje: **fase 1 / v1**), mesmo que o protótipo mostre mais.
- A v1 do jogo exportado tem só menu inicial (Continuar / Nova partida) e a tela de jogo. Configurações e histórico são da fase 3; idioma é da fase 4.
- Na v1 a mídia é importada pelos seletores ("Importar arquivo…"); a aba Mídia é da fase 2.

## Como trabalhamos
- O autor programa pouco: explique decisões em linguagem simples e peça permissão antes de mudanças grandes ou difíceis de desfazer.
- Respostas curtas (plano gratuito do Claude; respostas longas podem não terminar). Trabalho grande em partes.
- Desenvolvimento em **fatias pequenas**. Cada fatia: plano curto → construir → testes automáticos → link para o autor testar no navegador → revisão → correções → próxima fatia.
- Ordem prevista das fatias da fase 1: modelo de dados e salvar; mapa; comandos em blocos; roteiro; elenco, variáveis e condições; playtest; desfazer/refazer e menu Arquivo; exportação; Electron, importação de mídia, opção de exportar em .zip (pedido do autor) e instalador.
- Primeiro o editor roda no navegador; o Electron vem por último.
- O instalador Windows (`Palquinho Setup.exe`, sem assinatura) será gerado pelo GitHub Actions numa máquina Windows.

## Qualidade
- TypeScript estrito; arquivos pequenos; motor do jogo puro (sem DOM) e compartilhado entre playtest e jogo exportado.
- Testes automáticos para motor, roteiro e exportação; testes de interface com Playwright.
- Desempenho: mapa com 50 cenas fluido; jogo exportado leve (sem mídia, poucas centenas de KB).
- Commits pequenos e descritivos em português, direto na `main` ou em branch por fatia.

## Segurança de dependências (npm)
- Poucas dependências, só as essenciais e muito conhecidas (React, Vite, Electron, electron-builder, TypeScript, ferramentas de teste). Nada de pacotes pequenos para coisas simples.
- Versões exatas travadas no `package-lock.json`, que vai para o repositório; instalar sempre com `npm ci`.
- Não adotar versões publicadas há menos de 14 dias.
- Scripts de instalação desligados por padrão (`ignore-scripts=true` no `.npmrc`), liberando só os indispensáveis, com justificativa.
- `npm audit` a cada atualização; alertas do Dependabot ligados no GitHub.
- Atualizações deliberadas, uma de cada vez, nunca automáticas.
- `npm install` roda no ambiente do Claude e no GitHub Actions, não no PC do autor; o PC dele só recebe o instalador pronto.
