// Server-side strings (English / Portuguese) and answer-language helpers.
// Created by AI (Claude) for the ha-claude-chat project.

const STRINGS = {
  en: {
    new_conversation: 'New conversation',
    err_auth: 'Authentication error with your Claude account. If you have not signed in yet (or the session expired), open Settings (⚙) → Account. It may also be a temporary network problem.',
    err_rate: 'You have reached the usage limit of your Claude account. Try again later.',
    err_billing: 'There is a billing or credit problem with the Claude account.',
    err_overloaded: 'The Anthropic service is overloaded. Try again in a moment.',
    err_model: 'That model is not available on your account. Pick another one.',
    err_generic: 'An error occurred: {x}',
    warn_mcp: 'Could not connect to Home Assistant (MCP server: {status}). Check the URL in the app options.',
    interrupted: 'Request stopped.',
    tool_unavailable: 'This tool is not available in this app.',
    user_declined: 'The user declined this action.',
    assist_devices_only: 'Through Assist you can only control devices. For this action the user must use the Claude Chat app, where they can confirm it.',
    assist_busy: 'I am still working on the previous request.',
    assist_empty: 'I did not understand the request.',
    assist_timeout: 'That took too long. Please try again.',
    assist_done: 'Done.',
    files_only_config: 'In this app you can only use files inside {dir}.',
    admin_only: 'Only a Home Assistant administrator can do this. This user can look things up and control devices, but cannot change configuration, unlock locks or disarm alarms.',
    memory_admin_only: 'Only a Home Assistant administrator can change the instructions and memory file.',
  },
  pt: {
    new_conversation: 'Nova conversa',
    err_auth: 'Erro de autenticação na conta Claude. Se ainda não iniciaste sessão (ou se a sessão expirou), abre as Definições (⚙) → Conta. Também pode ser uma falha de rede temporária.',
    err_rate: 'Atingiste o limite de utilização da tua conta Claude. Tenta mais tarde.',
    err_billing: 'Há um problema de faturação ou créditos na conta Claude.',
    err_overloaded: 'O serviço da Anthropic está sobrecarregado. Tenta daqui a pouco.',
    err_model: 'Esse modelo não está disponível na tua conta. Escolhe outro.',
    err_generic: 'Ocorreu um erro: {x}',
    warn_mcp: 'Não consegui ligar ao Home Assistant (servidor MCP: {status}). Verifica o URL nas opções da app.',
    interrupted: 'Pedido interrompido.',
    tool_unavailable: 'Esta ferramenta não está disponível nesta app.',
    user_declined: 'O utilizador recusou esta ação.',
    assist_devices_only: 'Pelo Assist só podes controlar dispositivos. Para esta ação o utilizador tem de usar a app Claude Chat, onde pode confirmar.',
    assist_busy: 'Ainda estou a tratar do pedido anterior.',
    assist_empty: 'Não percebi o pedido.',
    assist_timeout: 'Demorei demasiado a responder. Tenta outra vez.',
    assist_done: 'Feito.',
    files_only_config: 'Nesta app só podes usar ficheiros dentro de {dir}.',
    admin_only: 'Só um administrador do Home Assistant pode fazer isto. Este utilizador pode consultar e controlar dispositivos, mas não alterar configuração, abrir fechaduras ou desarmar alarmes.',
    memory_admin_only: 'Só um administrador do Home Assistant pode alterar o ficheiro de instruções e memória.',
  },
};

/** UI language for server messages: 'pt' for any Portuguese, otherwise 'en'. */
export function uiLang(tag) {
  return /^pt\b/i.test(String(tag || '')) ? 'pt' : 'en';
}

export function t(lang, key, vars = {}) {
  const table = STRINGS[uiLang(lang)] || STRINGS.en;
  let s = table[key] ?? STRINGS.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** Resolve the language of a conversation from the app option and the request. */
export function resolveLang(option, requested) {
  if (option && option !== 'auto') return option;
  const r = String(requested || '').trim();
  return r || 'en';
}

/** Human description of the language Claude must answer in. */
export function answerLanguage(tag) {
  const tg = String(tag || 'en').trim();
  if (/^pt(-PT)?$/i.test(tg)) return 'European Portuguese (português de Portugal) — never Brazilian Portuguese';
  if (/^pt-BR$/i.test(tg)) return 'Brazilian Portuguese';
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(tg);
    if (name && name !== tg) return name;
  } catch {
    // tag inválida
  }
  return 'the language the user writes in';
}
