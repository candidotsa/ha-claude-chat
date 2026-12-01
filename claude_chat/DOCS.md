# Claude Chat

Conversa com o Claude dentro do Home Assistant. A app aparece na barra lateral ("Claude") e
funciona também na app Companion do telemóvel. O Claude consulta e altera a tua casa através
do servidor **ha-mcp**, e as alterações pedem a tua confirmação.

## Antes de começar

1. Instala a app **Home Assistant MCP Server** (ha-mcp), se ainda não a tiveres.
2. Nos registos da ha-mcp vês o endereço do servidor, com um caminho secreto
   (`/private_...`). Dentro do HA o endereço é `http://172.30.32.1:9583/private_...`.

## Configuração

| Opção | O que faz |
|---|---|
| `mcp_url` | Endereço do ha-mcp, por exemplo `http://172.30.32.1:9583/private_xxxx`. |
| `modelo` | Modelo das conversas novas: `opus`, `sonnet` ou `haiku`. Podes mudar em cada conversa. |
| `modelo_assist` | Modelo usado pelo Assist do HA (voz). O `haiku` é o mais rápido. |
| `confirmar_alteracoes` | Se ligado, o Claude pede autorização antes de mudar alguma coisa na casa. |
| `anthropic_api_key` | Opcional. Usa uma chave de API em vez da tua subscrição (pago à parte). |
| `token_claude` | Opcional. Token criado com `claude setup-token`, em vez de iniciar sessão na app. |

## Iniciar sessão

Abre a app → **Definições** → **Conta** → **Iniciar sessão**. Abre o link, autoriza com a tua
conta Claude e cola o código que aparece no fim. A sessão fica guardada na app.

## Instruções e memória

Em **Definições → Instruções e memória** escreves o que o Claude deve saber sempre (regras da
casa, preferências). O texto fica em `/addon_configs/<id>_claude_chat/CLAUDE.md`, que também
podes editar no File editor. Quando pedes ao Claude para memorizar ou esquecer algo, ele
atualiza este ficheiro.

## Confirmações

As consultas (estados, histórico, leitura de automatizações) correm sozinhas. Ações que
alteram a casa (ligar dispositivos, criar ou apagar automatizações, reiniciar, etc.) mostram
um cartão com **Permitir**, **Recusar** ou **Permitir tudo neste pedido**.

Se a ha-mcp estiver em **Read Only Mode**, o Claude só consegue consultar. Para permitir
alterações, desliga essa opção na app ha-mcp.

## Usar com o Assist do HA (voz)

1. No Marketplace (HACS), adiciona este repositório como repositório personalizado do tipo
   **Integração** e instala **Claude Chat**. Reinicia o Home Assistant.
2. Em **Definições → Dispositivos e serviços → Adicionar integração**, escolhe **Claude Chat**
   e preenche o URL e o token que aparecem na app em **Definições → Ligação**.
3. Em **Definições → Assistentes de voz**, escolhe **Claude Chat** como agente de conversa.

Pelo Assist o Claude só controla dispositivos (ligar, desligar, ajustar, correr scripts e
ativar cenas). Mudar configuração, abrir fechaduras ou desarmar alarmes fica para a app, onde
confirmas. As conversas do Assist aparecem no histórico da app.

## Notas

- As conversas ficam guardadas na app (`/data`) e entram nas cópias de segurança do HA.
- Esta app não está ligada ao claude.ai: não vê os teus projetos nem as conversas de lá.
- Cada pedido arranca o motor do Claude (cerca de 250 MB de RAM enquanto responde).
