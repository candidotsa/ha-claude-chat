# Claude Chat para Home Assistant

[English](README.md)

App (add-on) para o Home Assistant que põe um chat com o Claude na barra lateral, e uma
integração que permite ao **Assist** (a janela de conversa e a voz do HA) responder através
dela. O Claude consulta e controla a casa através do servidor
[ha-mcp](https://github.com/homeassistant-ai/ha-mcp) e pede confirmação antes de mudar
alguma coisa.

> **Projeto da comunidade, em beta.** Não é um produto oficial da Anthropic nem do Home
> Assistant, nem está associado a nenhum deles.

[![Adicionar repositório](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fcandidotsa%2Fha-claude-chat)
[![Abrir no HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=candidotsa&repository=ha-claude-chat&category=integration)

## Capturas de ecrã

<p>
  <img src="images/chat.png" alt="Conversa com a lista das luzes acesas" width="49%">
  <img src="images/confirm.png" alt="Cartão de confirmação antes de desligar uma luz" width="49%">
</p>
<p>
  <img src="images/settings.png" alt="Definições, separador Ligação com os dados do Assist" width="49%">
  <img src="images/phone-pt.png" alt="Vista de telemóvel com a interface em português" width="24%">
</p>

<sub>As capturas usam dados de uma casa inventada.</sub>

## O que faz

- Chat na barra lateral do HA, no computador e na app Companion, com respostas em tempo real.
- Acesso ao Home Assistant pelo ha-mcp: estados, histórico, automatizações, scripts, cenas,
  painéis, auxiliares, integrações…
- **Cartão de confirmação** para tudo o que altera a casa (Permitir / Recusar / Permitir tudo
  neste pedido). As consultas correm sozinhas.
- **Integração para o Assist**: a janela de conversa e os assistentes de voz do HA podem usar
  o Claude Chat como agente de conversa, com respostas curtas próprias para voz. Pelo Assist o
  Claude só controla dispositivos; mudar configuração, abrir fechaduras e desarmar alarmes
  fica para a app.
- **Fotos, PDFs e ficheiros de texto** como anexos (clipe, colar ou arrastar; câmara no
  telemóvel).
- Histórico de conversas e escolha do modelo (Opus, Sonnet, Haiku) em cada conversa.
- Ficheiro de **instruções e memória** que o Claude lê sempre e atualiza quando lhe pedes.
- Início de sessão com a tua **subscrição Claude** dentro da app, ou chave de API.
- Interface em **inglês e português**; o Claude responde na língua do teu Home Assistant.
- **Para toda a casa**: a integração acrescenta um painel "Claude" para todos os utilizadores do
  Home Assistant (os painéis das apps só aparecem a administradores). Cada pessoa tem as suas
  conversas; quem não é administrador pode perguntar e controlar dispositivos, mas não mudar
  configuração.

## Requisitos

- Home Assistant OS ou Supervised (para as apps), em `amd64` ou `aarch64`.
- A app **Home Assistant MCP Server** (ha-mcp). Desliga o *Read Only Mode* se quiseres que o
  Claude faça alterações.
- Uma subscrição Claude (Pro ou Max) **ou** uma chave de API da Anthropic. A utilização pela
  app conta para os limites do teu plano e tem de cumprir os termos da Anthropic.
- Cerca de 1 GB livre em disco e ~300 MB de RAM enquanto o Claude responde.

## Instalação

### 1. A app

1. **Definições → Apps → Loja de apps → ⋮ → Repositórios**, adiciona
   `https://github.com/candidotsa/ha-claude-chat`.
2. Instala o **Claude Chat**. A primeira instalação constrói a imagem no teu equipamento e
   pode demorar alguns minutos.
3. Na **Configuração** da app, põe em `mcp_url` o endereço do ha-mcp com o caminho secreto,
   por exemplo `http://172.30.32.1:9583/private_xxxx` (o caminho aparece nos registos da app
   ha-mcp). Inicia a app e liga **Mostrar na barra lateral**.
4. Abre **Claude** na barra lateral → **Definições → Conta → Iniciar sessão**. Abre o link,
   autoriza com a tua conta Claude e cola o código que aparece no fim.

### 2. A integração: painel para todos e Assist (opcional)

1. No Marketplace (HACS), adiciona este repositório como repositório personalizado do tipo
   **Integração**, instala **Claude Chat** e reinicia o Home Assistant.
2. **Definições → Dispositivos e serviços → Adicionar integração → Claude Chat**. Usa o URL e
   o token que aparecem na app em **Definições → Ligação**.
3. Aparece um painel **Claude** na barra lateral de todos os utilizadores. Os administradores
   podem desligar *Mostrar na barra lateral* na página da app, para ficarem com uma só entrada.
   O título e o ícone do painel mudam-se nas opções da integração; com o pacote
   [Simple Icons](https://github.com/vigonotion/hass-simpleicons) podes usar `si:claude`.
4. **Definições → Assistentes de voz**: escolhe **Claude Chat** como agente de conversa. Deixa
   ligada a opção de preferir comandos locais, para os comandos simples serem instantâneos.

## Opções

| Opção | O que faz |
|---|---|
| `mcp_url` | Endereço do ha-mcp com o caminho secreto. |
| `model` | Modelo das conversas novas: `opus`, `sonnet` ou `haiku`. |
| `assist_model` | Modelo usado pelo Assist (voz). O `haiku` é o mais rápido. |
| `language` | Língua da interface e das respostas: `auto` (segue o Home Assistant), `en` ou `pt`. |
| `confirm_changes` | Pede confirmação antes de o Claude alterar alguma coisa. Desligado, o Assist também pode mudar configuração. |
| `anthropic_api_key` | Opcional. Chave de API em vez da subscrição (paga à parte). |
| `claude_token` | Opcional. Token de longa duração criado com `claude setup-token`. |

Com o Home Assistant em português, estas opções aparecem com nomes e descrições em português
(«Modelo por omissão», «Língua»…). Até à versão 0.5 as opções tinham nomes portugueses
(`modelo`, `idioma`…); ao atualizar, a app copia os valores antigos para os nomes novos no
primeiro arranque.

## Como funciona

A app corre um pequeno servidor Node.js atrás do ingress do Home Assistant. Cada mensagem
arranca o [Claude Agent SDK](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) com o
servidor ha-mcp ligado. As ferramentas de leitura correm sozinhas; as que alteram alguma coisa
passam por um cartão de confirmação na interface. O acesso a ficheiros fica limitado à pasta de
configuração da própria app, onde está o ficheiro de instruções.

A integração (`custom_components/claude_chat`) regista um agente de conversa que envia cada
frase do Assist à app pela rede interna, autenticado com um token. Acrescenta também um painel
na barra lateral para todos os utilizadores: o Home Assistant autentica o utilizador e a
integração serve a interface da app, dizendo-lhe quem é o utilizador e se é administrador.

## Traduções

Tudo está escrito em inglês, com tradução para português:

| Parte | Ficheiros |
|---|---|
| Opções da app (separador Configuração) | `claude_chat/translations/<língua>.yaml` |
| Integração (configuração e opções) | `custom_components/claude_chat/translations/<língua>.json` (o `strings.json` é o original em inglês) |
| Interface do chat | a tabela `I18N` em `claude_chat/app/public/app.js` |
| Mensagens do servidor (erros, Assist) | `claude_chat/app/lib/i18n.mjs` |

Para acrescentar uma língua, copia as entradas em inglês, traduz e abre um pull request.

## Privacidade

As conversas e o ficheiro de instruções ficam guardados na app (`/data` e
`/addon_configs/<id>_claude_chat`) e entram nas cópias de segurança do HA. As tuas mensagens, e os dados da casa que o Claude consulta para responder,
são enviados à Anthropic para gerar as respostas.

## Resolução de problemas

- **«Sem sessão iniciada»**: abre Definições → Conta e inicia sessão outra vez.
- **«Não consigo ligar ao ha-mcp»**: confirma o `mcp_url` (com o caminho `/private_…`) e que a
  app ha-mcp está a correr. Usa *Testar ligação* em Definições → Ligação.
- **O Claude não consegue alterar nada**: desliga o *Read Only Mode* na app ha-mcp e reinicia-a.
- **O Assist diz que não chega à app**: confirma que a app está a correr e que o URL da
  integração é `http://<nome da app>:8099`, como aparece em Definições → Ligação.

## Licença

[MIT](LICENSE). Criado com a ajuda de IA (Claude).
