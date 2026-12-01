# Alterações

## 0.2.0

- O Assist do Home Assistant (janela de conversa e voz) pode responder através da app, com a
  integração **Claude Chat** (pasta `custom_components/claude_chat` deste repositório).
- Modo Assist: respostas curtas próprias para voz e modelo próprio (`modelo_assist`, Haiku por omissão).
- Pelo Assist o Claude só controla dispositivos (ligar, desligar, ajustar, scripts e cenas).
  Alterar configuração, abrir fechaduras ou desarmar alarmes fica para a app, com confirmação.
- As conversas do Assist aparecem no histórico da app com o prefixo "Assist:".

## 0.1.0

- Primeira versão (beta): chat com o Claude na barra lateral do Home Assistant.
- Acesso à casa através do ha-mcp, com confirmação das alterações.
- Início de sessão com a conta Claude dentro da app; alternativa com chave de API ou token.
- Histórico de conversas, escolha de modelo por conversa e ficheiro de instruções/memória editável.
