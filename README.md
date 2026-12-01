# Claude Chat para Home Assistant

App (add-on) para o Home Assistant que põe um chat com o Claude na barra lateral. O Claude
consulta e altera a casa através do [ha-mcp](https://github.com/homeassistant-ai/ha-mcp),
e pede confirmação antes de mudar alguma coisa.

> Projeto pessoal em beta. Não é um produto oficial da Anthropic nem do Home Assistant.

![Claude Chat](claude_chat/logo.png)

## O que faz

- Chat em português, com respostas em tempo real, no PC e no telemóvel (app Companion).
- Acesso ao Home Assistant pelo ha-mcp: estados, histórico, automatizações, scripts, painéis…
- Cartão de confirmação para ações que alteram a casa.
- Histórico de conversas e escolha do modelo (Opus, Sonnet, Haiku) em cada conversa.
- Ficheiro de instruções e memória que o Claude lê sempre e atualiza quando lhe pedes.
- Início de sessão com a tua conta Claude dentro da app (ou chave de API, se preferires).

## Instalação

1. No Home Assistant: **Definições → Apps → Loja de apps → ⋮ → Repositórios**.
2. Adiciona `https://github.com/candidotsa/ha-claude-chat`.
3. Instala **Claude Chat**, preenche o `mcp_url` na configuração e inicia a app.
4. Abre **Claude** na barra lateral → **Definições → Conta → Iniciar sessão**.

Mais detalhes em [claude_chat/DOCS.md](claude_chat/DOCS.md).

## Como funciona

A app corre um pequeno servidor Node.js (ingress do HA) que usa o
[Claude Agent SDK](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk). Cada pedido
arranca o motor do Claude com o servidor ha-mcp ligado. As ferramentas de leitura correm
sozinhas; as de escrita passam por uma confirmação na interface.

Criado com a ajuda de IA (Claude).
