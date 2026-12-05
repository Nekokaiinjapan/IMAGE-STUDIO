/* Image Studio · 提示词大模型引擎（纯前端直连，无服务端）
 * 支持 OpenAI 兼容协议（OpenAI / OpenRouter / DeepSeek / 硅基流动 / 阿里云百炼 / 智谱 / Moonshot / 自定义）、
 * Anthropic 原生协议、Google Gemini 原生协议。
 */
(() => {
  'use strict';

  const LLM_PROVIDERS = [
    {
      id: 'openai',
      label: 'OpenAI 官方',
      protocol: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-6.2-sol',
      models: ['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-terra', 'gpt-6-luna'],
      hint: 'OpenAI 官方对话接口（GPT-6 系列）。若用中转站，建议选「自定义（OpenAI 兼容）」。',
      keyPlaceholder: 'sk-...',
      urlPlaceholder: 'https://api.openai.com/v1',
    },
    {
      id: 'openrouter',
      label: 'OpenRouter',
      protocol: 'openai',
      baseUrl: 'https://openrouter.ai/api/v1',
      defaultModel: 'openai/gpt-6.2-sol',
      models: [
        'openai/gpt-6.2-sol',
        'openai/gpt-6.2-astra',
        'google/gemini-4-hydrogen',
        'google/gemini-4-neon',
        'google/gemini-4-carbon',
        'anthropic/claude-sonnet-5.5',
        'anthropic/claude-opus-5.5',
        'deepseek/deepseek-v4.1-flash',
        'moonshotai/kimi-k3',
        'z-ai/glm-5.3-flash',
      ],
      hint: '一个 Key 可调多家最新旗舰模型；如果生图也在用 OpenRouter，可点下方「沿用生图配置」。',
      keyPlaceholder: 'sk-or-...',
      urlPlaceholder: 'https://openrouter.ai/api/v1',
    },
    {
      id: 'deepseek',
      label: 'DeepSeek',
      protocol: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      defaultModel: 'deepseek-flash',
      models: ['deepseek-flash'],
      hint: 'DeepSeek 官方接口（deepseek-flash），响应快，中英文画面润色与扩写表现出色。',
      keyPlaceholder: 'sk-...',
      urlPlaceholder: 'https://api.deepseek.com/v1',
    },
    {
      id: 'gemini',
      label: 'Google Gemini',
      protocol: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      defaultModel: 'gemini-4-hydrogen',
      models: ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon'],
      hint: 'Google AI Studio 原生接口（Gemini 4 系列，使用 x-goog-api-key），支持自动过滤思维链。',
      keyPlaceholder: 'AIza...',
      urlPlaceholder: 'https://generativelanguage.googleapis.com/v1beta',
    },
    {
      id: 'anthropic',
      label: 'Anthropic (Claude)',
      protocol: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
      defaultModel: 'claude-sonnet-5-5',
      models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2'],
      hint: 'Anthropic 官方 /messages 接口（Claude 5.5+ 系列），已启用浏览器直连请求头。',
      keyPlaceholder: 'sk-ant-...',
      urlPlaceholder: 'https://api.anthropic.com/v1',
    },
    {
      id: 'siliconflow',
      label: '硅基流动 (SiliconFlow)',
      protocol: 'openai',
      baseUrl: 'https://api.siliconflow.cn/v1',
      defaultModel: 'deepseek-ai/DeepSeek-V4.1-Flash',
      models: [
        'deepseek-ai/DeepSeek-V4.1-Flash',
        'Qwen/Qwen3.8-27B',
        'zai-org/GLM-5.3-Flash',
        'zai-org/GLM-5.3',
      ],
      hint: '国内直连，支持 DeepSeek-V4.1-Flash、Qwen3.8、GLM-5.3 等新一代模型。',
      keyPlaceholder: 'sk-...',
      urlPlaceholder: 'https://api.siliconflow.cn/v1',
    },
    {
      id: 'dashscope',
      label: '阿里云百炼 (通义千问)',
      protocol: 'openai',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      defaultModel: 'qwen4-max',
      models: ['qwen4-max', 'qwen4-35b-a3b', 'qwen3.8-max', 'qwen3.8-flash'],
      hint: '阿里云百炼 OpenAI 兼容接口（Qwen 3.8 / Qwen 4 系列），国内访问稳定。',
      keyPlaceholder: 'sk-...',
      urlPlaceholder: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    },
    {
      id: 'zhipu',
      label: '智谱清言 (GLM)',
      protocol: 'openai',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      defaultModel: 'glm-5.3-flash',
      models: ['glm-5.3-flash', 'glm-5.3-flashx', 'glm-5.3'],
      hint: '智谱开放平台接口（GLM-5.3 系列），glm-5.3-flash 响应快且性价比高。',
      keyPlaceholder: '输入智谱 API Key',
      urlPlaceholder: 'https://open.bigmodel.cn/api/paas/v4',
    },
    {
      id: 'moonshot',
      label: 'Moonshot (Kimi)',
      protocol: 'openai',
      baseUrl: 'https://api.moonshot.cn/v1',
      defaultModel: 'kimi-k3',
      models: ['kimi-k3', 'kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed'],
      hint: '月之暗面 Kimi K3+ 接口，中文意境描述细腻。',
      keyPlaceholder: 'sk-...',
      urlPlaceholder: 'https://api.moonshot.cn/v1',
    },
    {
      id: 'custom',
      label: '自定义（OpenAI 兼容）',
      protocol: 'openai',
      baseUrl: '',
      defaultModel: 'deepseek-flash',
      models: [
        'deepseek-flash',
        'gpt-6.2-sol',
        'gpt-6.2-astra',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'claude-sonnet-5-5',
        'qwen4-max',
        'kimi-k3',
        'glm-5.3-flash',
      ],
      hint: '兼容 /chat/completions 的任意中转站、One-API / New-API / Ollama 等；点「测试连接」可拉取模型列表。',
      keyPlaceholder: 'sk-...',
      urlPlaceholder: 'https://your-api.example.com/v1',
    },
  ];

  const PROVIDER_MAP = Object.fromEntries(LLM_PROVIDERS.map((p) => [p.id, p]));

  const OPTIMIZE_STYLES = [
    {
      id: 'detailed',
      label: '细化扩写',
      generateRule: '在忠实保留用户核心主题的前提下，补充具体且协调的主体细节、动作神态、构图视角、光影层次、色彩氛围与材质质感，让画面更有完成度。',
      editRule: '在忠实保留用户编辑意图的前提下，把修改目标写得清晰具体（位置、外观、材质、光线融合），并明确说明需保持原图主体、姿势、构图和未改动区域的一致性。',
    },
    {
      id: 'cinematic',
      label: '写实摄影',
      generateRule: '改写为电影感写实摄影风格：明确镜头焦段、景深、自然光或电影布光、真实皮肤/织物/环境纹理、色调氛围与纪实构图，避免塑料感或过度平滑。',
      editRule: '按写实摄影后期标准优化编辑指令：强调真实光影衔接、色温一致、景深与颗粒自然融合，确保修改部分与原图摄影质感无缝统一。',
    },
    {
      id: 'anime',
      label: '二次元插画',
      generateRule: '改写为精致二次元/动漫插画风格：突出角色特征、表情眼神、发丝与服饰细节、通透光影、赛璐璐或精致厚涂质感与富有张力的构图。',
      editRule: '按二次元插画风格优化编辑指令：明确画风线条、上色质感与光影统一，保留原角色辨识度与画面协调性。',
    },
    {
      id: 'artistic',
      label: '艺术风格化',
      generateRule: '强化艺术表现力与美学风格：融入鲜明的视觉流派、笔触肌理、色彩对比、留白与氛围叙事，呈现高审美完成度。',
      editRule: '按艺术化风格转换或精修方向优化编辑指令：明确笔触、媒介质感、色彩情绪，同时注明需要保留的原图结构与关键元素。',
    },
    {
      id: 'concise',
      label: '精简提炼',
      generateRule: '去除冗余、抽象空泛或互相矛盾的修饰，保留最关键的视觉要素，精炼成清晰、紧凑、出图执行度极高的提示词。',
      editRule: '将编辑指令提炼得直接、无歧义，分清修改重点与保留约束，减少无关描述。',
    },
  ];

  const STYLE_MAP = Object.fromEntries(OPTIMIZE_STYLES.map((s) => [s.id, s]));

  const OPTIMIZE_LANGS = [
    { id: 'auto', label: '跟随原文' },
    { id: 'zh', label: '中文' },
    { id: 'en', label: 'English' },
  ];

  function getProvider(id) {
    return PROVIDER_MAP[id] || PROVIDER_MAP.deepseek;
  }

  function normalizeBaseUrl(rawUrl, protocol = 'openai') {
    let base = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!base) return '';
    if (protocol === 'openai') {
      base = base.replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');
    } else if (protocol === 'anthropic') {
      base = base.replace(/\/messages$/i, '').replace(/\/models$/i, '');
    } else if (protocol === 'gemini') {
      base = base.replace(/\/models(?:\/.*)?$/i, '');
    }
    return base.replace(/\/+$/, '');
  }

  function humanError(status, message) {
    const m = String(message || '').trim();
    if (status === 401) return `大模型 API Key 无效（${m || '未授权'}）`;
    if (status === 403) return `大模型接口无权限或地区受限（${m || '拒绝访问'}）`;
    if (status === 404) return `大模型接口地址或模型 ID 不存在（${m || '404'}）`;
    if (status === 429) return `大模型额度不足或请求频率受限（${m || '429'}）`;
    if (status >= 500) return `大模型上游服务异常 ${status}（${m || '请稍后重试'}）`;
    return `大模型请求失败 ${status}（${m || '未知错误'}）`;
  }

  function stripThinkTags(text, { streaming = false } = {}) {
    let out = String(text || '');
    // 移除已闭合的 <think>...</think>
    out = out.replace(/<think>[\s\S]*?<\/think>/gi, '');
    // 流式阶段若正处于未闭合的 <think> 内，隐藏思考内容
    if (streaming) {
      const openIdx = out.search(/<think>/i);
      if (openIdx !== -1) out = out.slice(0, openIdx);
    } else {
      out = out.replace(/<think>[\s\S]*$/i, '');
    }
    return out;
  }

  function cleanOptimizedPrompt(raw, { streaming = false } = {}) {
    let text = stripThinkTags(raw, { streaming }).trim();
    if (!text) return '';
    // 去掉偶发的 markdown 代码围栏
    const fenced = text.match(/^```(?:prompt|text|markdown)?\s*\r?\n([\s\S]*?)(?:\r?\n```)?$/i);
    if (fenced) text = fenced[1].trim();
    // 去掉首尾成对引号
    if (!streaming && text.length >= 2) {
      const pairs = [
        ['"', '"'],
        ['“', '”'],
        ['「', '」'],
      ];
      for (const [l, r] of pairs) {
        if (text.startsWith(l) && text.endsWith(r)) {
          text = text.slice(1, -1).trim();
          break;
        }
      }
    }
    return text;
  }

  function extractTextContent(content) {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && part.type === 'text' && typeof part.text === 'string') return part.text;
          return '';
        })
        .join('');
    }
    return '';
  }

  function buildOptimizeMessages({ prompt, style = 'detailed', lang = 'auto', mode = 'generate', imageModel = '', size = '', uploadCount = 0 }) {
    const styleDef = STYLE_MAP[style] || STYLE_MAP.detailed;
    const isEdit = mode === 'edit';
    const langRule =
      lang === 'zh'
        ? '输出语言：必须使用自然流畅的简体中文。'
        : lang === 'en'
          ? '输出语言：必须使用地道、具象的英文（English）撰写提示词。'
          : '输出语言：与用户原提示词保持一致的语言（若中英混杂则统一为更自然的一种）。';

    const contextBits = [];
    if (imageModel) contextBits.push(`目标出图模型：${imageModel}`);
    if (size && size !== 'auto') contextBits.push(`目标画面尺寸：${size}`);
    if (isEdit && uploadCount > 0) contextBits.push(`用户已上传原图数量：${uploadCount} 张`);

    const system = [
      isEdit
        ? '你是专业的 AI 图片编辑指令优化专家。你的任务是将用户的编辑需求改写为更精准、可执行、保持原图一致性的图片编辑提示词。'
        : '你是专业的 AI 绘画提示词优化专家。你的任务是将用户的想法改写为画面感强、细节丰富且现代图像生成模型容易准确执行的自然语言提示词。',
      `优化方向（${styleDef.label}）：${isEdit ? styleDef.editRule : styleDef.generateRule}`,
      langRule,
      '写作规范：',
      '1. 使用清晰具体的自然语言画面描述，不要堆砌过时的权重括号或无意义标签（如 (masterpiece:1.4), 8k, best quality, trending on artstation）。',
      '2. 忠实于用户原本的主题、主体数量与核心诉求，不要擅自篡改主题。',
      '3. 控制在一段紧凑连贯的文本内（通常 40~160 字中文或 35~120 词英文），信息密度高而不冗长。',
      '4. 只输出最终优化后的提示词正文，绝对不要输出解释、前言、标题、引号或 Markdown 代码块。',
      contextBits.length ? `当前画布参考：${contextBits.join('；')}。` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const user = isEdit
      ? `请优化以下图片编辑指令：\n${prompt}`
      : `请优化以下绘画提示词：\n${prompt}`;

    return { system, messages: [{ role: 'user', content: user }] };
  }

  function buildAssistantSystemPrompt({ mode = 'generate', imageModel = '', size = '', currentPrompt = '', uploadCount = 0, includeContext = true } = {}) {
    const lines = [
      '你是 Image Studio 内置的「AI 提示词助手」，专门帮助用户打磨文生图提示词、编写图片编辑指令、构思画面创意、分析提示词问题并提供多方向改写建议。',
      '交流原则：',
      '1. 回答简洁实用、重点明确，默认使用简体中文交流（如果用户要求英文提示词，说明可用中文，提示词本身用英文）。',
      '2. 面向现代文生图 / 编辑模型（如 GPT-Image、Seedream、Flux、Qwen-Image、Gemini Image），使用自然、具象、无冲突的视觉语言描述主体、构图、光线、材质与氛围；避免过时的 Stable Diffusion 括号权重堆砌。',
      '3. 【重要格式】每当你给出可直接用于生图或图片编辑的完整提示词时，务必将其单独放在 ```prompt 代码块中，代码块内只放提示词正文，不要夹杂编号或解释。例如：',
      '```prompt',
      '清晨的京都青石板小巷，薄雾与微雨……',
      '```',
      '如果需要给多个风格方案，请分别使用多个独立的 ```prompt 代码块，方便用户一键填入界面。',
    ];

    if (includeContext) {
      const ctx = [];
      ctx.push(`当前模式：${mode === 'edit' ? '图片编辑' : '文生图'}`);
      if (imageModel) ctx.push(`目标出图模型：${imageModel}`);
      if (size && size !== 'auto') ctx.push(`画幅尺寸：${size}`);
      if (mode === 'edit') ctx.push(`已上传原图：${uploadCount} 张`);
      lines.push('');
      lines.push(`【当前画布状态】${ctx.join(' ｜ ')}`);
      if (currentPrompt && currentPrompt.trim()) {
        lines.push(`【用户提示词输入框当前内容】\n${currentPrompt.trim()}`);
      }
    }

    return lines.join('\n');
  }

  /* ---------------------------------------------------------------- 协议请求 */

  async function readSseLines(response, onData) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line || line.startsWith(':')) return;
      if (line.startsWith('data:')) {
        const data = line.slice(5).trim();
        if (data) onData(data);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) processLine(line);
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) processLine(line);
    }
  }

  async function parseErrorResponse(res) {
    const text = await res.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      /* 非 JSON */
    }
    const msg =
      payload?.error?.message ||
      payload?.message ||
      (typeof payload?.error === 'string' ? payload.error : '') ||
      text.slice(0, 220) ||
      `HTTP ${res.status}`;
    const err = new Error(humanError(res.status, msg));
    err.status = res.status;
    err.upstream = msg;
    return err;
  }

  async function requestOpenAI({ baseUrl, apiKey, model, system, messages, stream, maxTokens, useCompletionTokens = false, signal, onDelta, onThinking }) {
    const endpoint = `${baseUrl}/chat/completions`;
    const body = {
      model,
      messages: system ? [{ role: 'system', content: system }, ...messages] : messages,
      stream: Boolean(stream),
    };
    if (maxTokens) {
      body[useCompletionTokens ? 'max_completion_tokens' : 'max_tokens'] = maxTokens;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });

    const ctype = res.headers.get('content-type') || '';
    if (!res.ok) throw await parseErrorResponse(res);

    if (stream && ctype.includes('text/event-stream') && res.body) {
      let full = '';
      await readSseLines(res, (data) => {
        if (data === '[DONE]') return;
        let chunk;
        try {
          chunk = JSON.parse(data);
        } catch {
          return;
        }
        if (chunk.error) {
          throw new Error(chunk.error.message || '大模型流式输出错误');
        }
        const choice = chunk.choices?.[0];
        if (!choice) return;
        const delta = choice.delta || {};
        const reasoning = delta.reasoning_content || delta.reasoning || '';
        if (reasoning) onThinking?.(reasoning);

        let piece = '';
        if (delta.content !== undefined && delta.content !== null) {
          piece = extractTextContent(delta.content);
        } else if (choice.message?.content) {
          piece = extractTextContent(choice.message.content);
        }
        if (piece) {
          full += piece;
          onDelta?.(piece, full);
        }
      });
      return full;
    }

    const payload = await res.json().catch(() => null);
    if (!payload) throw new Error('大模型返回了无法解析的内容');
    if (payload.error) throw new Error(payload.error.message || '大模型返回错误');
    const text = extractTextContent(payload.choices?.[0]?.message?.content);
    if (text) onDelta?.(text, text);
    return text;
  }

  async function requestAnthropic({ baseUrl, apiKey, model, system, messages, stream, maxTokens, signal, onDelta, onThinking }) {
    const endpoint = `${baseUrl}/messages`;
    const body = {
      model,
      max_tokens: maxTokens || 2048,
      messages: messages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
      stream: Boolean(stream),
    };
    if (system) body.system = system;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });

    const ctype = res.headers.get('content-type') || '';
    if (!res.ok) throw await parseErrorResponse(res);

    if (stream && ctype.includes('text/event-stream') && res.body) {
      let full = '';
      await readSseLines(res, (data) => {
        if (data === '[DONE]') return;
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          return;
        }
        if (event.type === 'error' || event.error) {
          throw new Error(event.error?.message || 'Anthropic 返回错误');
        }
        if (event.type === 'content_block_delta') {
          if (event.delta?.type === 'thinking_delta' && event.delta.thinking) {
            onThinking?.(event.delta.thinking);
          } else if (event.delta?.type === 'text_delta' && event.delta.text) {
            full += event.delta.text;
            onDelta?.(event.delta.text, full);
          }
        }
      });
      return full;
    }

    const payload = await res.json().catch(() => null);
    if (!payload) throw new Error('Anthropic 返回了无法解析的内容');
    if (payload.error) throw new Error(payload.error.message || 'Anthropic 返回错误');
    const text = (payload.content || [])
      .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('');
    if (text) onDelta?.(text, text);
    return text;
  }

  async function requestGemini({ baseUrl, apiKey, model, system, messages, stream, maxTokens, signal, onDelta, onThinking }) {
    const cleanModel = String(model || '').replace(/^models\//i, '');
    const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
    const endpoint = `${baseUrl}/models/${encodeURIComponent(cleanModel)}:${action}`;

    const body = {
      contents: messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      generationConfig: {
        maxOutputTokens: maxTokens || 2048,
      },
    };
    if (system) {
      body.systemInstruction = { parts: [{ text: system }] };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });

    const ctype = res.headers.get('content-type') || '';
    if (!res.ok) throw await parseErrorResponse(res);

    const consumeParts = (chunk, acc) => {
      if (chunk.error) throw new Error(chunk.error.message || 'Gemini 返回错误');
      const cand = chunk.candidates?.[0];
      const parts = cand?.content?.parts || [];
      for (const part of parts) {
        if (!part || typeof part.text !== 'string') continue;
        if (part.thought) {
          onThinking?.(part.text);
        } else {
          acc.full += part.text;
          onDelta?.(part.text, acc.full);
        }
      }
      if (cand?.finishReason) acc.finishReason = cand.finishReason;
    };

    if (stream && ctype.includes('text/event-stream') && res.body) {
      const acc = { full: '', finishReason: '' };
      await readSseLines(res, (data) => {
        if (data === '[DONE]') return;
        let chunk;
        try {
          chunk = JSON.parse(data);
        } catch {
          return;
        }
        consumeParts(chunk, acc);
      });
      if (!acc.full && acc.finishReason && acc.finishReason !== 'STOP') {
        throw new Error(`Gemini 未返回内容（原因：${acc.finishReason}）`);
      }
      return acc.full;
    }

    const payload = await res.json().catch(() => null);
    if (!payload) throw new Error('Gemini 返回了无法解析的内容');
    const acc = { full: '', finishReason: '' };
    const list = Array.isArray(payload) ? payload : [payload];
    for (const chunk of list) consumeParts(chunk, acc);
    if (!acc.full && acc.finishReason && acc.finishReason !== 'STOP') {
      throw new Error(`Gemini 未返回内容（原因：${acc.finishReason}）`);
    }
    return acc.full;
  }

  /** 合并连续同角色消息并确保以 user 开头（Anthropic / Gemini 严格要求交替角色） */
  function normalizeMessages(rawMessages) {
    const out = [];
    for (const m of rawMessages || []) {
      if (!m || typeof m.content !== 'string') continue;
      const content = m.content.trim();
      if (!content) continue;
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      if (out.length && out[out.length - 1].role === role) {
        out[out.length - 1].content += `\n\n${content}`;
      } else {
        out.push({ role, content });
      }
    }
    while (out.length && out[0].role !== 'user') out.shift();
    return out;
  }

  /** 统一的大模型对话入口（支持自动流式降级） */
  async function chat({ config, system, messages, stream = true, maxTokens, signal, onDelta, onThinking }) {
    const provider = getProvider(config?.provider);
    const protocol = provider.protocol || 'openai';
    const baseUrl = normalizeBaseUrl(config?.baseUrl || provider.baseUrl, protocol);
    const apiKey = String(config?.apiKey || '').trim();
    const model = String(config?.model || provider.defaultModel || '').trim();
    const cleanMessages = normalizeMessages(messages);

    if (!baseUrl) throw new Error('请先在设置中填写大模型 API 地址（Base URL）');
    if (!apiKey) throw new Error('请先在设置中填写大模型 API Key');
    if (!model) throw new Error('请先在设置中选择或填写大模型 ID');
    if (!cleanMessages.length) throw new Error('消息内容不能为空');

    const preferCompletionTokens =
      protocol === 'openai' && /api\.openai\.com/i.test(baseUrl) && /^(o[1-9]|gpt-[5-9])/i.test(model);

    const runOnce = (useStream, useCompletionTokens = preferCompletionTokens) => {
      const req = {
        baseUrl,
        apiKey,
        model,
        system,
        messages: cleanMessages,
        stream: useStream,
        maxTokens,
        useCompletionTokens,
        signal,
        onDelta,
        onThinking,
      };
      if (protocol === 'anthropic') return requestAnthropic(req);
      if (protocol === 'gemini') return requestGemini(req);
      return requestOpenAI(req);
    };

    const callWithTokenFallback = async (useStream) => {
      try {
        return await runOnce(useStream, preferCompletionTokens);
      } catch (err) {
        const msg = err.upstream || err.message || '';
        const tokenParamRejected =
          protocol === 'openai' &&
          err.name !== 'AbortError' &&
          (err.status === 400 || err.status === 422) &&
          /max_tokens|max_completion_tokens/i.test(msg);
        if (!tokenParamRejected) throw err;
        return await runOnce(useStream, !preferCompletionTokens);
      }
    };

    try {
      return await callWithTokenFallback(stream);
    } catch (err) {
      const streamRejected =
        stream &&
        err.name !== 'AbortError' &&
        (err.status === 400 || err.status === 422) &&
        /stream/i.test(err.upstream || err.message || '');
      if (!streamRejected) throw err;
      return await callWithTokenFallback(false);
    }
  }

  /** 测试大模型连接并尽可能拉取可用模型列表 */
  async function testConnection(config, signal) {
    const provider = getProvider(config?.provider);
    const protocol = provider.protocol || 'openai';
    const baseUrl = normalizeBaseUrl(config?.baseUrl || provider.baseUrl, protocol);
    const apiKey = String(config?.apiKey || '').trim();
    const model = String(config?.model || provider.defaultModel || '').trim();

    if (!baseUrl) throw new Error('先填大模型 Base URL');
    if (!apiKey) throw new Error('先填大模型 API Key');

    if (protocol === 'gemini') {
      const res = await fetch(`${baseUrl}/models?pageSize=200`, {
        headers: { 'x-goog-api-key': apiKey },
        signal,
      });
      if (!res.ok) throw await parseErrorResponse(res);
      const data = await res.json().catch(() => ({}));
      const ids = (data.models || [])
        .filter((m) => !Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//i, ''))
        .filter(Boolean);
      return { models: ids, count: ids.length, probed: false };
    }

    if (protocol === 'anthropic') {
      const res = await fetch(`${baseUrl}/models`, {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        signal,
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const ids = (data.data || []).map((m) => m.id).filter(Boolean);
        return { models: ids, count: ids.length, probed: false };
      }
      if (res.status !== 404 && res.status !== 405) throw await parseErrorResponse(res);
      // 某些代理不暴露 /models，改发一次最小对话探测
      await requestAnthropic({
        baseUrl,
        apiKey,
        model: model || provider.defaultModel,
        system: '',
        messages: [{ role: 'user', content: 'hi' }],
        stream: false,
        maxTokens: 8,
        signal,
      });
      return { models: [], count: 0, probed: true };
    }

    // OpenAI 兼容
    const res = await fetch(`${baseUrl}/models`, {
      headers: { authorization: `Bearer ${apiKey}` },
      signal,
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      const ids = (data.data || data.models || [])
        .map((m) => (typeof m === 'string' ? m : m.id || m.name))
        .filter(Boolean);
      return { models: ids, count: ids.length, probed: false };
    }
    if (res.status !== 404 && res.status !== 405) throw await parseErrorResponse(res);

    // 部分兼容接口（如智谱 / 特定中转）不提供 /models，退回最小对话测试
    if (!model) throw await parseErrorResponse(res);
    await requestOpenAI({
      baseUrl,
      apiKey,
      model,
      system: '',
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
      maxTokens: 16,
      signal,
    });
    return { models: [], count: 0, probed: true };
  }

  /* ---------------------------------------------------------------- 消息分段解析（用于渲染提示词卡片） */

  /**
   * 把大模型回复拆分为普通文本段和代码块段（```prompt ... ``` 优先标记为 prompt 卡片）。
   * 兼容流式尚未闭合的围栏。
   */
  function parseMessageBlocks(rawText, { streaming = false } = {}) {
    const text = stripThinkTags(rawText, { streaming });
    const blocks = [];
    const fenceRe = /```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = fenceRe.exec(text)) !== null) {
      if (match.index > lastIndex) {
        const prose = text.slice(lastIndex, match.index).trim();
        if (prose) blocks.push({ type: 'text', content: prose });
      }
      const lang = (match[1] || '').toLowerCase();
      const body = match[2].trim();
      if (body) {
        blocks.push({
          type: lang === 'prompt' || lang === '' || lang === 'text' ? 'prompt' : 'code',
          lang,
          content: body,
        });
      }
      lastIndex = fenceRe.lastIndex;
    }

    const tail = text.slice(lastIndex);
    if (tail.trim()) {
      // 流式阶段可能有未闭合的 ```prompt 围栏
      const openMatch = tail.match(/^([\s\S]*?)```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*)$/);
      if (openMatch) {
        const before = openMatch[1].trim();
        if (before) blocks.push({ type: 'text', content: before });
        const lang = (openMatch[2] || '').toLowerCase();
        const body = openMatch[3].trim();
        if (body) {
          blocks.push({
            type: lang === 'prompt' || lang === '' || lang === 'text' ? 'prompt' : 'code',
            lang,
            content: body,
            incomplete: true,
          });
        }
      } else {
        blocks.push({ type: 'text', content: tail.trim() });
      }
    }

    return blocks;
  }

  const api = {
    LLM_PROVIDERS,
    OPTIMIZE_STYLES,
    OPTIMIZE_LANGS,
    getProvider,
    normalizeBaseUrl,
    normalizeMessages,
    stripThinkTags,
    cleanOptimizedPrompt,
    buildOptimizeMessages,
    buildAssistantSystemPrompt,
    parseMessageBlocks,
    chat,
    testConnection,
  };

  if (typeof window !== 'undefined') window.PromptAI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
