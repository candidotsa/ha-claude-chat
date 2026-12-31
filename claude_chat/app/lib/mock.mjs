// Fake agent, only to test the interface without a Claude account (MOCK_AGENT=1).
// Created by AI (Claude) for the ha-claude-chat project.
import crypto from 'node:crypto';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function query({ prompt: rawPrompt, options }) {
  let prompt = rawPrompt;
  const session = options.resume || crypto.randomUUID();
  let interrupted = false;
  async function* gen() {
    if (typeof prompt !== 'string') {
      for await (const m of rawPrompt) {
        const c = m.message.content;
        prompt = `${c.filter((b) => b.type === 'text').map((b) => b.text).pop()} [${c.filter((b) => b.type !== 'text' || b.text.startsWith('<attached_file')).map((b) => b.type).join(', ')}]`;
        break;
      }
    }
    yield { type: 'system', subtype: 'init', session_id: session, mcp_servers: [{ name: 'ha', status: options.mcpServers?.ha ? 'connected' : 'failed' }], parent_tool_use_id: null };
    const say = async function* (msgId, text) {
      yield { type: 'stream_event', parent_tool_use_id: null, event: { type: 'message_start', message: { id: msgId } } };
      yield { type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } } };
      for (const w of text.split(/(?<= )/)) {
        if (interrupted || options.abortController?.signal.aborted) return;
        await sleep(25);
        yield { type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: w } } };
      }
      yield { type: 'assistant', parent_tool_use_id: null, message: { id: msgId, content: [{ type: 'text', text }] } };
    };
    yield* say('msg_1', `Got it: **${prompt}**. I will check the living room light first, then turn it on.\n\n- point 1\n- point 2\n\n| a | b |\n|---|---|\n| 1 | 2 |`);
    if (interrupted) return;
    // read tool (runs on its own)
    const t1 = { id: 'toolu_r' + Date.now(), name: 'mcp__ha__ha_get_state', input: { entity_id: 'light.living_room' } };
    yield { type: 'assistant', parent_tool_use_id: null, message: { id: 'msg_2', content: [{ type: 'tool_use', ...t1 }] } };
    const p1 = await options.canUseTool(t1.name, t1.input, { toolUseID: t1.id, signal: options.abortController.signal });
    yield { type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: t1.id, content: p1.behavior === 'allow' ? '{"state":"off"}' : p1.message, is_error: p1.behavior !== 'allow' }] } };
    // write tool (asks for confirmation)
    const t2 = { id: 'toolu_w' + Date.now(), name: 'mcp__ha__ha_call_service', input: { domain: 'light', service: 'turn_on', entity_id: 'light.living_room' } };
    yield { type: 'assistant', parent_tool_use_id: null, message: { id: 'msg_3', content: [{ type: 'tool_use', ...t2 }] } };
    const p2 = await options.canUseTool(t2.name, t2.input, { toolUseID: t2.id, signal: options.abortController.signal });
    if (interrupted) return;
    yield { type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: t2.id, content: p2.behavior === 'allow' ? 'ok' : p2.message, is_error: p2.behavior !== 'allow' }] } };
    if (/automat/i.test(prompt)) {
      const t3 = { id: 'toolu_c' + Date.now(), name: 'mcp__ha__ha_config_set_automation', input: { identifier: 'automation.test', config: { alias: 'Test' } } };
      yield { type: 'assistant', parent_tool_use_id: null, message: { id: 'msg_5', content: [{ type: 'tool_use', ...t3 }] } };
      const p3 = await options.canUseTool(t3.name, t3.input, { toolUseID: t3.id, signal: options.abortController.signal });
      yield { type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: t3.id, content: p3.behavior === 'allow' ? 'ok' : p3.message, is_error: p3.behavior !== 'allow' }] } };
    }
    yield* say('msg_4', p2.behavior === 'allow' ? 'Done, the living room light is on.' : 'I did not turn on the light, as you asked.');
    yield { type: 'result', subtype: 'success', is_error: false, result: 'ok', session_id: session, duration_ms: 1234, total_cost_usd: 0.01 };
  }
  const it = gen();
  it.interrupt = async () => {
    interrupted = true;
  };
  return it;
}
