# Claude Chat para Home Assistant

[English](README.md)

App (add-on) para o Home Assistant que põe um chat com o Claude na barra lateral, e uma
integração que permite ao **Assist** (a janela de conversa e a voz do HA) responder através
dela. O Claude consulta e controla a casa através do servidor
[ha-mcp](https://github.com/homeassistant-ai/ha-mcp) e pede confirmação antes de mudar
alguma coisa.

> **Projeto da comunidade, em beta.** Não é um produto oficial da Anthropic nem do Home
> Assistant, nem está associado a nenhum deles.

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
| `modelo` | Modelo das conversas novas: `opus`, `sonnet` ou `haiku`. |
| `modelo_assist` | Modelo usado pelo Assist (voz). O `haiku` é o mais rápido. |
| `idioma` | Língua da interface e das respostas: `auto` (segue o Home Assistant), `en` ou `pt`. |
| `confirmar_alteracoes` | Pede confirmação antes de o Claude alterar alguma coisa. Desligado, o Assist também pode mudar configuração. |
| `anthropic_api_key` | Opcional. Chave de API em vez da subscrição (paga à parte). |
| `token_claude` | Opcional. Token de longa duração criado com `claude setup-token`. |

## Privacidade

As conversas e o ficheiro de instruções ficam guardados na app e entram nas cópias de
segurança do HA. As tuas mensagens, e os dados da casa que o Claude consulta para responder,
são enviados à Anthropic para gerar as respostas.

## Licença

[MIT](LICENSE). Criado com a ajuda de IA (Claude).
