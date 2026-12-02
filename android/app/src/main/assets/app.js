/* Image Studio · 独立版（无服务端）
 * 直接调用 OpenAI / OpenRouter 图像接口；Key 只存本机，图片只存本机 IndexedDB。
 */
(() => {
  'use strict';

  const LS_KEY = 'imagestudio.v1';
  const APP_VERSION = '1.0.5';
  const DB_NAME = 'imagestudio';
  const DB_STORE = 'records';
  const CUSTOM = '__custom__';

  const PRESETS = {
    openai: {
      baseUrl: 'https://api.openai.com/v1',
      models: ['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst'],
      defaultModel: 'gpt-image-2.5-flare',
    },
    openrouter: {
      baseUrl: 'https://openrouter.ai/api/v1',
      models: [
        'openai/gpt-image-2.6-flare', 'openai/gpt-image-2.6-sunburst',
        'openai/gpt-image-2.5-flare', 'openai/gpt-image-2.5-sunburst',
        'microsoft/mai-image-2.7', 'microsoft/mai-image-2.7-flash',
        'x-ai/grok-imagine-image-2.0',
        'bytedance-seed/seedream-5-5', 'bytedance-seed/seedream-5-0-pro',
        'google/gemini-3-pro-image-preview', 'qwen/qwen-image-2.1-pro',
        'black-forest-labs/flux-3-image',
      ],
      defaultModel: 'openai/gpt-image-2.5-flare',
    },
    custom: {
      baseUrl: '',
      models: [
        'gpt-image-2.6-flare',
        'gpt-image-2.6-sunburst',
        'seedream-5.5',
        'seedream-5.0-pro',
        'gpt-image-2.5-flare',
        'gpt-image-2.5-sunburst',
        'seedream-5.0-flash',
        'flux-3-image',
        'qwen-image-2.1-pro',
        'dall-e-3',
      ],
      defaultModel: 'gpt-image-2.6-flare',
    },
  };

  const PROVIDER_HINTS = {
    openai: '官方接口。用中转站时选「自定义」更合适，地址换成中转地址即可。',
    openrouter: 'OpenRouter 的图像接口走 /images，参数会自动转换。',
    custom: 'OpenAI 兼容接口：调用 /images/generations、/images/edits。下面是常用模型推荐，没有的用「自定义…」手填。',
  };

  const CAPS = window.MODEL_CAPS?.models || {};
  const $ = (s) => document.querySelector(s);

  const el = {
    modeTabs: $('#modeTabs'), uploadBlock: $('#uploadBlock'), dropzone: $('#dropzone'),
    fileInput: $('#fileInput'), thumbs: $('#thumbs'), btnClearUploads: $('#btnClearUploads'),
    maskRow: $('#maskRow'), maskInput: $('#maskInput'), btnPickMask: $('#btnPickMask'),
    maskPreview: $('#maskPreview'), maskName: $('#maskName'), btnClearMask: $('#btnClearMask'),
    prompt: $('#prompt'), promptCount: $('#promptCount'), promptLabel: $('#promptLabel'),
    modelSelect: $('#modelSelect'), model: $('#model'),
    sizeSelect: $('#sizeSelect'), size: $('#size'),
    resolutionField: $('#resolutionField'), resolution: $('#resolution'),
    quality: $('#quality'), background: $('#background'), format: $('#format'), n: $('#n'),
    compression: $('#compression'), moderation: $('#moderation'),
    btnRun: $('#btnRun'), btnCancel: $('#btnCancel'), status: $('#status'),
    results: $('#results'), empty: $('#empty'),
    history: $('#history'), historyEmpty: $('#historyEmpty'), historyCount: $('#historyCount'),
    resultCount: $('#resultCount'), keyState: $('#keyState'), btnSettings: $('#btnSettings'), btnTheme: $('#btnTheme'),
    dialog: $('#settingsDialog'), setProvider: $('#setProvider'), setBaseUrl: $('#setBaseUrl'),
    providerHint: $('#providerHint'),
    setApiKey: $('#setApiKey'), setRemember: $('#setRemember'), setStream: $('#setStream'),
    setNotify: $('#setNotify'), notifyWarning: $('#notifyWarning'), themePick: $('#themePick'),
    envKeyHint: $('#envKeyHint'), testResult: $('#testResult'),
    btnTest: $('#btnTest'), btnSettingsSave: $('#btnSettingsSave'), btnSettingsCancel: $('#btnSettingsCancel'),
    lightbox: $('#lightbox'), lightboxImg: $('#lightboxImg'), lightboxMeta: $('#lightboxMeta'),
    lightboxEdit: $('#lightboxEdit'), lightboxDownload: $('#lightboxDownload'),
    lightboxClose: $('#lightboxClose'), lightboxCopy: $('#lightboxCopy'),
    lightboxDelete: $('#lightboxDelete'), btnClearHistory: $('#btnClearHistory'),
    toasts: $('#toasts'), btnClear: $('#btnClear'), btnOpenOutput: $('#btnOpenOutput'),
    promptChips: $('#promptChips'), uploadHint: $('#uploadHint'),
    logoBtn: $('#logoBtn'), logoViewer: $('#logoViewer'), logoViewerImg: $('#logoViewerImg'),
  };

  const state = {
    mode: 'generate',
    provider: 'openrouter',
    baseUrl: '',
    apiKey: '',
    remember: true,
    stream: true,
    notify: true,
    theme: 'light',
    models: [],
    uploads: [],
    mask: null,
    busy: false,
    controller: null,
    ticker: null,
    startedAt: 0,
    living: null,
    records: [],
    lightboxRecord: null,
    wakeLock: null,
  };

  /* ---------------------------------------------------------------- 工具 */

  function toast(message, kind = '') {
    const node = document.createElement('div');
    node.className = `toast${kind ? ' is-' + kind : ''}`;
    node.textContent = message;
    el.toasts.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transition = 'opacity .25s';
      setTimeout(() => node.remove(), 260);
    }, kind === 'error' ? 5200 : 2400);
  }

  function setStatus(text, kind = '') {
    if (!text) {
      el.status.hidden = true;
      el.status.textContent = '';
      return;
    }
    el.status.hidden = false;
    el.status.className = `status${kind ? ' is-' + kind : ''}`;
    el.status.innerHTML = '';
    if (kind === 'loading') {
      const spin = document.createElement('span');
      spin.className = 'spinner';
      el.status.appendChild(spin);
    }
    const label = document.createElement('span');
    label.textContent = text;
    el.status.appendChild(label);
  }

  const formatSeconds = (ms) => `${(ms / 1000).toFixed(1)}s`;
  const preset = (name = state.provider) => PRESETS[name] || PRESETS.openai;
  const capsOf = (model) => {
    const entry = CAPS[model];
    if (!entry) return null;
    return { ...(entry.params || {}), streaming: Boolean(entry.streaming) };
  };

  async function copyText(text) {
    const value = String(text || '');
    if (!value) return toast('这条记录没有提示词', 'error');
    try {
      await navigator.clipboard.writeText(value);
      toast('提示词已复制', 'ok');
    } catch {
      // 旧 WebView 里 clipboard API 可能被拒，退回 execCommand
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) toast('提示词已复制', 'ok');
        else toast('复制失败，请长按选择', 'error');
      } catch {
        toast('复制失败，请长按选择', 'error');
      }
    }
  }

  /* ---------------------------------------------------------------- 主题 */

  function applyTheme(theme, persist = true) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = state.theme;
    el.btnTheme.textContent = state.theme === 'light' ? '☾' : '☀';
    el.btnTheme.title = state.theme === 'light' ? '切换到黑夜模式' : '切换到白金模式';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'light' ? '#fbf9ff' : '#080a10');

    // 黑夜模式换用夜间风格的立绘
    const logoSrc = state.theme === 'dark' ? './icon-night-256.png' : './icon.png';
    for (const img of document.querySelectorAll('img[data-logo]')) img.src = logoSrc;

    for (const btn of document.querySelectorAll('#themePick .theme-option')) {
      btn.classList.toggle('is-active', btn.dataset.themeValue === state.theme);
    }
    if (persist) saveSettings();
  }

  function openLogoViewer() {
    el.logoViewerImg.src = state.theme === 'dark' ? './icon-night-512.png' : './icon-512.png';
    el.logoViewer.hidden = false;
  }

  function closeLogoViewer() {
    el.logoViewer.hidden = true;
  }

  /* ---------------------------------------------------------------- 设置 */

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      state.provider = ['openai', 'openrouter', 'custom'].includes(saved.provider) ? saved.provider : 'openrouter';
      state.baseUrl = saved.baseUrl || preset().baseUrl;
      state.remember = saved.remember !== false;
      state.stream = saved.stream !== false;
      state.notify = saved.notify !== false;
      state.theme = saved.theme === 'dark' ? 'dark' : 'light';
      if (state.remember && saved.apiKey) state.apiKey = saved.apiKey;
    } catch {
      state.baseUrl = preset().baseUrl;
    }
    if (!state.baseUrl && state.provider !== 'custom') state.baseUrl = preset().baseUrl;
  }

  function saveSettings() {
    const payload = {
      provider: state.provider,
      baseUrl: state.baseUrl,
      remember: state.remember,
      stream: state.stream,
      notify: state.notify,
      theme: state.theme,
    };
    if (state.remember) payload.apiKey = state.apiKey;
    localStorage.setItem(LS_KEY, JSON.stringify(payload));
  }

  /* ---------------------------------------------------------------- 存储 */

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          const store = db.createObjectStore(DB_STORE, { keyPath: 'id' });
          store.createIndex('ts', 'ts');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(record) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbAll(limit = 60) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const out = [];
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).index('ts').openCursor(null, 'prev');
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor && out.length < limit) {
          out.push(cursor.value);
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function dbDelete(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbClear() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /* ---------------------------------------------------------------- 表单 */

  function currentModel() {
    const picked = el.modelSelect.value;
    if (!picked || picked === CUSTOM) return el.model.value.trim();
    return picked;
  }

  function setModel(value) {
    const v = String(value || '').trim();
    if (v && state.models.includes(v)) {
      el.modelSelect.value = v;
      el.model.hidden = true;
    } else {
      el.modelSelect.value = CUSTOM;
      el.model.value = v;
      el.model.hidden = false;
    }
  }

  function currentSize() {
    const picked = el.sizeSelect.value;
    if (picked === CUSTOM) return el.size.value.trim() || '1024x1024';
    return picked;
  }

  function fillModels(models) {
    const keep = currentModel();
    state.models = models.slice();
    el.modelSelect.innerHTML = '';
    for (const id of state.models) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = id;
      el.modelSelect.appendChild(opt);
    }
    const custom = document.createElement('option');
    custom.value = CUSTOM;
    custom.textContent = '自定义…';
    el.modelSelect.appendChild(custom);
    if (keep) setModel(keep);
  }

  function refreshResolution() {
    const list = capsOf(currentModel())?.resolution || [];
    // 尺寸：OpenRouter 模式下，模型若没有 aspect_ratio 能力，尺寸选项没有意义
    const caps = capsOf(currentModel());
    const sizeField = el.sizeSelect.closest('.field');
    if (sizeField) {
      sizeField.hidden = state.provider === 'openrouter' && caps && !(caps.aspect_ratio?.length);
    }


    if (state.provider !== 'openrouter' || !list.length) {
      el.resolutionField.hidden = true;
      el.resolution.innerHTML = '';
      return;
    }
    const keep = el.resolution.value;
    el.resolution.innerHTML = '';
    for (const value of list) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      el.resolution.appendChild(opt);
    }
    el.resolution.value = list.includes(keep) ? keep : list.includes('1K') ? '1K' : list[0];
    el.resolutionField.hidden = false;
  }

  function editLimit(model = currentModel()) {
    const m = String(model || '').trim();
    const caps = capsOf(m);
    if (state.provider === 'openrouter' && caps) {
      const ref = caps.input_references;
      if (!Array.isArray(ref) || Number(ref[1]) <= 0) {
        return { supported: false, min: 0, max: 0 };
      }
      return { supported: true, min: Number(ref[0]) || 0, max: Number(ref[1]) };
    }
    if (/^dall-e-3/i.test(m)) return { supported: false, min: 0, max: 0 };
    if (/^dall-e-2/i.test(m)) return { supported: true, min: 1, max: 1 };
    return { supported: true, min: 1, max: 16 };
  }

  function refreshEditUI() {
    // OpenRouter 的 /images 接口不接受 mask 参数，直接隐藏遮罩行避免误导
    if (el.maskRow) el.maskRow.hidden = state.provider === 'openrouter';
    if (el.btnClearUploads) el.btnClearUploads.hidden = state.uploads.length === 0;
    if (!el.uploadHint) return;

    const limit = editLimit();
    const count = state.uploads.length;
    if (!limit.supported) {
      el.uploadHint.textContent = '当前模型不支持图片编辑，请换用其他模型';
      el.uploadHint.classList.add('is-error');
      return;
    }
    if (count > limit.max) {
      el.uploadHint.textContent = `已选 ${count} 张，超出当前模型上限（最多 ${limit.max} 张）`;
      el.uploadHint.classList.add('is-error');
      return;
    }
    el.uploadHint.classList.remove('is-error');
    el.uploadHint.textContent = count
      ? `已选 ${count} / ${limit.max} 张`
      : `最多 ${limit.max} 张 · 从相册选`;
  }

  function pickAspect(size, allowed) {
    const fallback = ['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16', '21:9'];
    const list = Array.isArray(allowed) && allowed.length ? allowed : fallback;
    const m = /^(\d{2,5})x(\d{2,5})$/i.exec(String(size || '').trim());
    if (!m) return list.includes('auto') ? 'auto' : list[0];
    const target = Math.log(Number(m[1]) / Number(m[2]));
    let best = list[0];
    let bestDiff = Infinity;
    for (const ratio of list) {
      if (!ratio || ratio === 'auto') continue;
      const [a, b] = ratio.split(':').map(Number);
      if (!a || !b) continue;
      const diff = Math.abs(Math.log(a / b) - target);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = ratio;
      }
    }
    return best;
  }

  /* ---------------------------------------------------------------- 请求体 */

  function buildOpenAIParams(modelOverride) {
    const model = modelOverride || currentModel() || 'gpt-image-2';
    const legacy = /^dall-e/i.test(model);
    const p = { model, prompt: el.prompt.value.trim() };
    // 数量：dall-e-3 只支持 1，其余 1~10
    p.n = Math.max(1, Math.min(legacy ? 1 : 10, Number(el.n.value) || 1));
    const size = currentSize();
    if (size && size !== 'auto') p.size = size;
    if (!legacy) {
      const quality = el.quality.value;
      if (quality && quality !== 'auto') p.quality = quality;
      const bg = el.background.value;
      if (bg && bg !== 'auto') p.background = bg;
      const fmt = el.format.value;
      if (fmt && fmt !== 'png') {
        p.output_format = fmt;
        const c = Number(el.compression.value);
        if (Number.isFinite(c)) p.output_compression = c;
      }
      const mod = el.moderation.value;
      if (mod && mod !== 'auto') p.moderation = mod;
    } else {
      p.response_format = 'b64_json';
    }
    return p;
  }

  function buildOpenRouterParams(modelOverride) {
    const model = modelOverride || currentModel();
    const caps = capsOf(model);
    const p = { model, prompt: el.prompt.value.trim() };

    const maxN = caps?.n ? caps.n[1] : 10;
    p.n = Math.max(1, Math.min(maxN, Number(el.n.value) || 1));

    // 模型没声明 aspect_ratio 就不发（例如 360° 全景模型只支持 n）
    if (!caps || (Array.isArray(caps.aspect_ratio) && caps.aspect_ratio.length)) {
      p.aspect_ratio = pickAspect(currentSize(), caps?.aspect_ratio);
    }

    const res = el.resolutionField.hidden ? '' : el.resolution.value;
    if (res && caps?.resolution?.includes(res)) p.resolution = res;

    const quality = el.quality.value;
    if (quality && quality !== 'auto' && (!caps || caps.quality?.includes(quality))) p.quality = quality;

    const bg = el.background.value;
    if (bg && bg !== 'auto' && (!caps ? true : caps.background?.includes(bg))) p.background = bg;

    const fmt = el.format.value;
    if (fmt && fmt !== 'png' && (!caps ? true : caps.output_format?.includes(fmt))) {
      p.output_format = fmt;
      const c = Number(el.compression.value);
      if (Number.isFinite(c) && (!caps || caps.output_compression)) p.output_compression = c;
    }
    return p;
  }

  /* ---------------------------------------------------------------- 请求 */

  const dataUrlOf = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.readAsDataURL(file);
    });

  function isHeicBytes(bytes) {
    if (!bytes || bytes.length < 12) return false;
    const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (ftyp !== 'ftyp') return false;
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    return /^(heic|heix|hevc|hevx|mif1|msf1)$/i.test(brand);
  }

  function safeUploadName(file, fallbackBase = 'image') {
    const ext = extOf(file.type || 'image/png');
    const raw = String(file.name || '').trim();
    if (!raw || !/\.(png|jpe?g|webp)$/i.test(raw)) {
      const stem = raw.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || fallbackBase;
      return `${stem}.${ext}`;
    }
    return raw;
  }

  /** 无损原分辨率转为 PNG（不缩小尺寸、不降质压缩），用于 HEIC 或非 PNG 遮罩转码 */
  async function transcodeLosslessToPng(file, fallbackBase = 'image') {
    let bitmap = null;
    let img = null;
    let url = null;
    try {
      let width = 0;
      let height = 0;
      if (typeof createImageBitmap === 'function') {
        try {
          bitmap = await createImageBitmap(file);
          width = bitmap.width;
          height = bitmap.height;
        } catch {
          bitmap = null;
        }
      }
      if (!bitmap) {
        url = URL.createObjectURL(file);
        img = await new Promise((resolve, reject) => {
          const elImg = new Image();
          elImg.onload = () => resolve(elImg);
          elImg.onerror = () => reject(new Error('decode failed'));
          elImg.src = url;
        });
        width = img.naturalWidth;
        height = img.naturalHeight;
      }
      if (!width || !height) throw new Error('empty image');

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap || img, 0, 0);
      const pngBlob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
      });
      const stem = String(file.name || fallbackBase).replace(/\.[^.]+$/, '') || fallbackBase;
      return new File([pngBlob], `${stem}.png`, { type: 'image/png' });
    } finally {
      if (bitmap) bitmap.close?.();
      if (url) URL.revokeObjectURL(url);
    }
  }

  /** 不压缩原图：PNG/JPEG/WebP 原字节保留（仅补齐缺失后缀）；HEIC/HEIF 无损转成原分辨率 PNG */
  async function normalizeUploadFile(file) {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const sniffed = sniffMime(head);
    const heic = isHeicBytes(head) || /heic|heif/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');

    if (sniffed && !heic) {
      const fixedName = safeUploadName({ name: file.name, type: sniffed }, 'image');
      if (file.name === fixedName && file.type === sniffed) return file;
      return new File([file], fixedName, { type: sniffed, lastModified: file.lastModified });
    }

    if (heic || !sniffed) {
      try {
        return await transcodeLosslessToPng(file, 'image');
      } catch {
        throw new Error(
          heic
            ? `当前设备不支持直接解码 HEIC（${file.name || '图片'}），请先转为 JPG/PNG`
            : `不支持的图片格式（${file.name || file.type || '未知'}）`
        );
      }
    }
    return file;
  }

  /** 遮罩必须为 PNG：PNG 原样保留，WebP 等无损转为保留 Alpha 的 PNG */
  async function normalizeMaskFile(file) {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const sniffed = sniffMime(head);
    if (sniffed === 'image/png') {
      const fixedName = safeUploadName({ name: file.name, type: 'image/png' }, 'mask');
      if (file.name === fixedName && file.type === 'image/png') return file;
      return new File([file], fixedName, { type: 'image/png', lastModified: file.lastModified });
    }
    try {
      return await transcodeLosslessToPng(file, 'mask');
    } catch {
      throw new Error(`遮罩无法转为 PNG（${file.name || '未知文件'}），请选择 PNG 遮罩`);
    }
  }

  function apiUrl(kind, provider = state.provider) {
    const base = state.baseUrl.replace(/\/+$/, '');
    if (provider === 'openrouter') return `${base}/images`;
    return `${base}/images/${kind === 'edit' ? 'edits' : 'generations'}`;
  }

  function headers(json = true) {
    const h = { authorization: `Bearer ${state.apiKey}` };
    if (json) h['content-type'] = 'application/json';
    return h;
  }

  function humanError(status, message) {
    const m = String(message || '');
    if (status === 401) return `API Key 无效（${m}）`;
    if (status === 403) return `没有权限或地区受限（${m}）`;
    if (status === 404) return `接口或模型不存在（${m}）`;
    if (status === 429) return `额度或频率受限（${m}）`;
    if (status >= 500) return `上游异常 ${status}（${m}）`;
    return `请求失败 ${status}（${m}）`;
  }

  async function endpointCount(model) {
    try {
      const base = state.baseUrl.replace(/\/+$/, '');
      // 按段编码，别把 openai/gpt-image 里的 / 变成 %2F
      const path = String(model).split('/').map(encodeURIComponent).join('/');
      const res = await fetch(`${base}/images/models/${path}/endpoints`);
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data.endpoints) ? data.endpoints.length : null;
    } catch {
      return null;
    }
  }

  async function run() {
    if (state.busy) return;
    const prompt = el.prompt.value.trim();
    if (!prompt) return toast('先写点提示词吧', 'error');
    if (!state.apiKey) {
      toast('还没填 API Key', 'error');
      return openSettings();
    }
    if (!currentModel()) {
      toast('还没有选择模型，点「测试连接」拉取，或手填模型名', 'error');
      return;
    }
    if (state.mode === 'edit') {
      const limit = editLimit(currentModel());
      if (!limit.supported) return toast('当前模型不支持图片编辑，请换用其他模型', 'error');
      if (!state.uploads.length) return toast('图片编辑需要先选原图', 'error');
      if (state.uploads.length > limit.max) {
        return toast(`当前模型最多支持 ${limit.max} 张原图，请先删掉多余图片`, 'error');
      }
    }

    const n = Number(el.n.value) || 1;
    const caps = capsOf(currentModel());
    // 只有模型支持流式时才请求流式（很多第三方模型不支持，发了会直接报错）
    const supportsStream = !caps || caps.streaming !== false;
    const stream = state.stream && n === 1 && supportsStream;
    if (state.stream && n > 1) toast('多张会自动关掉流式预览');
    if (state.stream && !supportsStream && state.provider === 'openrouter') {
      toast('该模型不支持流式，已改用普通请求');
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    state.controller = controller;

    setBusy(true);
    startTicker(stream ? '正在生成' : '请求已发出');
    keepAwake();
    // 通知开关只决定要不要起前台服务；任务标记始终传，返回键才不会杀进程
    window.AndroidBridge?.beginJob?.('正在生成图片…', state.notify);

    let endpoint = '';
    const meta = { startedAt, prompt, model: currentModel(), mode: state.mode };
    // 锁存本次请求所需的服务类型与编辑原图/遮罩快照，防止等待或自动降级重试期间被界面改动影响
    const runProvider = state.provider;
    const uploadsSnapshot = state.uploads.slice();
    const maskSnapshot = state.mask;

    const attempt = async (useStream) => {
      endpoint = apiUrl(meta.mode, runProvider);
      let res;

      if (meta.mode === 'edit' && runProvider !== 'openrouter') {
        const form = new FormData();
        const field = uploadsSnapshot.length > 1 ? 'image[]' : 'image';
        for (const f of uploadsSnapshot) form.append(field, f, safeUploadName(f, 'image'));
        const params = buildOpenAIParams(meta.model);
        for (const [k, v] of Object.entries(params)) {
          if (k !== 'model' && k !== 'prompt') form.append(k, String(v));
        }
        form.append('model', meta.model);
        form.append('prompt', prompt);
        if (maskSnapshot) form.append('mask', maskSnapshot, safeUploadName(maskSnapshot, 'mask'));
        if (useStream) form.append('stream', 'true');
        res = await fetch(endpoint, { method: 'POST', headers: headers(false), body: form, signal: controller.signal });
      } else if (meta.mode === 'edit') {
        const refs = [];
        for (const f of uploadsSnapshot) refs.push({ type: 'image_url', image_url: { url: await dataUrlOf(f) } });
        const body = { ...buildOpenRouterParams(meta.model), input_references: refs };
        if (useStream) body.stream = true;
        res = await fetch(endpoint, { method: 'POST', headers: headers(true), body: JSON.stringify(body), signal: controller.signal });
      } else {
        const params = runProvider === 'openrouter' ? buildOpenRouterParams(meta.model) : buildOpenAIParams(meta.model);
        if (useStream) params.stream = true;
        res = await fetch(endpoint, { method: 'POST', headers: headers(true), body: JSON.stringify(params), signal: controller.signal });
      }

      const ctype = res.headers.get('content-type') || '';
      if (!res.ok || !ctype.includes('text/event-stream')) {
        const text = await res.text();
        let payload = null;
        try {
          payload = JSON.parse(text);
        } catch {
          /* 非 JSON */
        }
        if (!res.ok) {
          const msg = payload?.error?.message || payload?.message || text.slice(0, 200) || `HTTP ${res.status}`;
          const err = new Error(humanError(res.status, msg));
          err.status = res.status;
          err.upstream = msg;
          throw err;
        }
        if (!payload) throw new Error('接口返回了无法解析的内容');
        await collect(payload, meta);
        return;
      }

      await consumeStream(res, meta);
    };

    try {
      try {
        await attempt(stream);
      } catch (err) {
        // 上游不认 stream 时自动退回普通请求重试一次
        const streamRejected = stream && err.name !== 'AbortError' && err.status === 400 && /stream|partial/i.test(err.upstream || '');
        if (!streamRejected) throw err;
        toast('该模型不支持流式，已改用普通请求重试');
        await attempt(false);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setStatus('已取消');
      } else {
        // 把实际请求地址带上，方便判断是不是路径/服务类型选错了
        const where = endpoint ? `　→ POST ${endpoint}` : '';
        let extra = '';
        // OpenRouter 报“找不到端点”时，顺手查一下该模型在你账号下的端点数量
        if (/no endpoint|endpoint.*not found/i.test(err.message) && state.provider === 'openrouter') {
          const count = await endpointCount(currentModel());
          if (count !== null) {
            extra = count
              ? `　（该模型公开端点 ${count} 个，但你的账号用不了，检查账户的 Provider/隐私设置或余额）`
              : '　（该模型当前没有任何可用端点）';
          }
        }
        setStatus(err.message + extra + where, 'error');
        toast(err.message, 'error');
      }
    } finally {
      clearLive();
      setBusy(false);
      releaseAwake();
      // 无条件撤销：中途关掉通知也不会留下僵尸服务
      window.AndroidBridge?.endJob?.();
    }
  }

  async function consumeStream(res, meta) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let completed = null;

    const handleFrame = (frame) => {
      let data = '';
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data || data === '[DONE]') return;
      let event;
      try {
        event = JSON.parse(data);
      } catch {
        return;
      }
      const type = event.type || '';
      if (type.endsWith('partial_image')) showLive(event.b64_json);
      else if (type.endsWith('completed')) completed = event;
      else if (type === 'error' || event.error) throw new Error(event.error?.message || '生成失败');
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || '';
      for (const frame of frames) handleFrame(frame);
    }

    // 结尾可能没有 \n\n，把残留缓冲也解析一次，避免丢掉最后一张图
    buffer += decoder.decode();
    if (buffer.trim()) handleFrame(buffer);

    if (!completed) throw new Error('流结束了但没有拿到最终图片');
    await collect({ data: [{ b64_json: completed.b64_json, media_type: completed.media_type }], usage: completed.usage }, meta);
  }

  /** 按文件头判断真实格式，不依赖接口给的元数据 */
  function sniffMime(bytes) {
    if (!bytes || bytes.length < 12) return null;
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
    if (String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === 'WEBP') return 'image/webp';
    return null;
  }

  function mimeFromFormat(fmt) {
    const f = String(fmt || '').toLowerCase();
    if (f === 'jpeg' || f === 'jpg') return 'image/jpeg';
    if (f === 'webp') return 'image/webp';
    if (f === 'png') return 'image/png';
    return null;
  }

  /** 兼容两种返回：b64_json（官方/多数接口）与 url（部分中转站） */
  async function recordFromItem(item, meta, outputFormat) {
    let blob = null;
    let remoteUrl = null;

    if (item.b64_json) {
      const bin = atob(item.b64_json);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      // 优先级：文件头 > 接口字段 > 顶层 output_format > 兜底
      const mime = sniffMime(bytes) || item.media_type || mimeFromFormat(outputFormat) || 'image/png';
      blob = new Blob([bytes], { type: mime });
    } else if (item.url) {
      // 先尝试下载成 blob（可离线、可存相册）；跨域失败就退回远程地址
      try {
        const res = await fetch(item.url);
        if (res.ok) {
          const raw = await res.blob();
          const bytes = new Uint8Array(await raw.arrayBuffer());
          blob = new Blob([bytes], { type: sniffMime(bytes) || raw.type || 'image/png' });
        }
      } catch {
        /* 跨域或网络失败，保留 url */
      }
      if (!blob) remoteUrl = item.url;
    } else {
      return null;
    }

    return {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      ts: Date.now(),
      mode: meta.mode,
      prompt: meta.prompt,
      model: meta.model,
      ms: Date.now() - meta.startedAt,
      mime: blob?.type || mimeFromFormat(outputFormat) || 'image/png',
      blob,
      remoteUrl,
    };
  }

  async function collect(payload, meta) {
    const items = Array.isArray(payload.data) ? payload.data : [];
    if (!items.length) throw new Error('接口没有返回图片');

    const saved = [];
    let saveFailed = false;
    for (const item of items) {
      const record = await recordFromItem(item, meta, payload.output_format);
      if (!record) continue;
      // 存储写满不该影响展示：图已经花钱生成了，先让它出来
      try {
        await dbPut(record);
      } catch {
        saveFailed = true;
      }
      saved.push(record);
    }
    if (saveFailed) toast('本地存储写入失败（可能已满），这张图不会出现在历史里', 'error');
    if (!saved.length) throw new Error('返回数据里没有图片');

    state.records.unshift(...saved);
    renderResults();
    await refreshHistory();
    setStatus(`完成 · ${saved.length} 张 · ${formatSeconds(Date.now() - meta.startedAt)}`, 'ok');
    toast(`完成 ${saved.length} 张`, 'ok');
    if (state.notify) window.AndroidBridge?.notifyDone?.(`已生成 ${saved.length} 张`);
    if (window.matchMedia('(max-width: 980px)').matches) {
      el.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------------------------------------------------------------- 预览 */

  function showLive(b64) {
    if (!b64) return;
    if (!state.living) {
      const card = document.createElement('article');
      card.className = 'card is-live';
      const wrap = document.createElement('div');
      wrap.className = 'card-img-wrap';
      const img = document.createElement('img');
      img.alt = '实时预览';
      const tag = document.createElement('span');
      tag.className = 'live-tag';
      tag.textContent = 'LIVE';
      wrap.append(img, tag);
      card.appendChild(wrap);
      el.results.prepend(card);
      state.living = { card, img };
      el.empty.hidden = true;
    }
    state.living.img.src = `data:image/png;base64,${b64}`;
  }

  function clearLive() {
    if (state.living) {
      state.living.card.remove();
      state.living = null;
    }
  }

  /* ---------------------------------------------------------------- 渲染 */

  // 对象 URL 分池管理，重绘前统一回收，避免长期使用内存只涨不降
  const pools = { results: [], history: [], thumbs: [] };
  let lightboxUrl = null;
  let maskPreviewUrl = null;

  function makeUrl(record, poolName) {
    if (!record.blob) return record.remoteUrl || '';
    const url = URL.createObjectURL(record.blob);
    if (poolName && pools[poolName]) pools[poolName].push(url);
    return url;
  }

  function releasePool(name) {
    for (const url of pools[name]) URL.revokeObjectURL(url);
    pools[name] = [];
  }

  function extOf(mime) {
    const m = String(mime || '');
    if (/jpe?g/i.test(m)) return 'jpg';
    if (/webp/i.test(m)) return 'webp';
    return 'png';
  }

  function renderResults() {
    releasePool('results');
    el.results.innerHTML = '';
    for (const record of state.records) el.results.appendChild(buildCard(record));
    el.empty.hidden = state.records.length > 0;
    el.resultCount.textContent = state.records.length ? `· ${state.records.length} 张` : '';
  }

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  async function saveRecord(record) {
    let blob = record.blob;
    // 只有远程地址的记录（中转站返回 url 且跨域下载失败）在这里再试一次
    if (!blob && record.remoteUrl) {
      try {
        const res = await fetch(record.remoteUrl);
        if (res.ok) blob = await res.blob();
      } catch {
        /* 忽略 */
      }
    }
    if (!blob) return toast('这张图没有可保存的数据（远程图片无法下载）', 'error');
    // 扩展名跟随实际格式，别把 jpeg/webp 存成 .png
    const name = `imagestudio-${record.id}.${extOf(blob.type || record.mime)}`;

    const bridge = window.AndroidBridge;
    if (bridge && typeof bridge.saveImage === 'function') {
      try {
        const buffer = new Uint8Array(await blob.arrayBuffer());
        const result = String(bridge.saveImage(bytesToBase64(buffer), name, blob.type || 'image/png'));
        if (result.startsWith('ok')) toast('已保存到相册', 'ok');
        else toast(`保存失败：${result.slice(3) || result}`, 'error');
      } catch (err) {
        toast(`保存失败：${err.message}`, 'error');
      }
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('已开始下载', 'ok');
  }

  async function deleteRecord(record) {
    await dbDelete(record.id);
    state.records = state.records.filter((r) => r.id !== record.id);
    renderResults();
    await refreshHistory();
  }

  function buildCard(record) {
    const card = document.createElement('article');
    card.className = 'card';

    const wrap = document.createElement('div');
    wrap.className = 'card-img-wrap';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'card-img';
    const img = document.createElement('img');
    img.src = makeUrl(record, 'results');
    img.alt = record.prompt?.slice(0, 30) || '结果';
    img.loading = 'lazy';
    open.appendChild(img);
    open.addEventListener('click', () => openLightbox(record));
    wrap.appendChild(open);

    const body = document.createElement('div');
    body.className = 'card-body';
    const p = document.createElement('p');
    p.className = 'card-prompt';
    p.textContent = record.prompt || '（没有记录提示词）';
    p.title = record.prompt || '';
    const meta = document.createElement('div');
    meta.className = 'card-meta';
    meta.textContent = `${record.model} · ${formatSeconds(record.ms || 0)}`;
    body.append(p, meta);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'btn btn-sm';
    save.textContent = '保存';
    save.addEventListener('click', () => saveRecord(record));

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn btn-sm';
    edit.textContent = '编辑';
    edit.addEventListener('click', () => sendRecordToEdit(record));

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn btn-sm';
    copy.textContent = '复制提示词';
    copy.addEventListener('click', () => copyText(record.prompt));

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-sm';
    del.textContent = '删除';
    del.addEventListener('click', async () => {
      await deleteRecord(record);
    });

    actions.append(save, edit, copy, del);
    card.append(wrap, body, actions);
    return card;
  }

  async function refreshHistory() {
    let items = [];
    try {
      items = await dbAll(60);
    } catch {
      items = [];
    }
    releasePool('history');
    el.history.innerHTML = '';
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item';
      btn.title = item.prompt || '';
      const img = document.createElement('img');
      img.src = makeUrl(item, 'history');
      img.alt = item.prompt?.slice(0, 20) || '历史';
      img.loading = 'lazy';
      img.decoding = 'async';
      btn.appendChild(img);
      btn.addEventListener('click', () => openLightbox(item));
      el.history.appendChild(btn);
    }
    el.historyEmpty.hidden = items.length > 0;
    el.historyCount.textContent = items.length ? `· ${items.length} 张` : '';
  }

  function openLightbox(record) {
    state.lightboxRecord = record;
    if (lightboxUrl) URL.revokeObjectURL(lightboxUrl);
    lightboxUrl = record.blob ? URL.createObjectURL(record.blob) : null;
    const url = lightboxUrl || record.remoteUrl || '';
    el.lightboxImg.src = url;
    el.lightboxMeta.textContent = record.prompt || '（没有记录提示词）';
    el.lightboxMeta.title = record.prompt || '';
    el.lightboxEdit.hidden = false;
    el.lightboxCopy.hidden = false;
    el.lightboxDownload.hidden = false;
    el.lightboxDelete.hidden = false;
    el.lightboxDownload.href = url;
    el.lightboxDownload.download = `imagestudio-${record.id}.${extOf(record.mime || record.blob?.type)}`;
    el.lightbox.hidden = false;
  }

  function openFileLightbox(file, title) {
    state.lightboxRecord = null;
    if (lightboxUrl) URL.revokeObjectURL(lightboxUrl);
    lightboxUrl = URL.createObjectURL(file);
    el.lightboxImg.src = lightboxUrl;
    el.lightboxMeta.textContent = title || file.name || '原图预览';
    el.lightboxMeta.title = title || file.name || '';
    el.lightboxEdit.hidden = true;
    el.lightboxCopy.hidden = true;
    el.lightboxDownload.hidden = true;
    el.lightboxDelete.hidden = true;
    el.lightbox.hidden = false;
  }

  function closeLightbox() {
    el.lightbox.hidden = true;
    el.lightboxImg.removeAttribute('src');
    if (lightboxUrl) {
      URL.revokeObjectURL(lightboxUrl);
      lightboxUrl = null;
    }
  }

  /* ---------------------------------------------------------------- 状态 */

  function setBusy(busy) {
    state.busy = busy;
    el.btnRun.disabled = busy;
    el.btnCancel.hidden = !busy;
    if (!busy) {
      clearInterval(state.ticker);
      state.ticker = null;
      el.btnRun.textContent = state.mode === 'edit' ? '开始编辑' : '生成图片';
    }
  }

  function startTicker(text) {
    state.startedAt = Date.now();
    const paint = () => setStatus(`${text} ${Math.floor((Date.now() - state.startedAt) / 1000)}s`, 'loading');
    paint();
    state.ticker = setInterval(paint, 1000);
  }

  async function keepAwake() {
    try {
      if ('wakeLock' in navigator) state.wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      /* 忽略 */
    }
  }

  function releaseAwake() {
    try {
      state.wakeLock?.release?.();
    } catch {
      /* 忽略 */
    }
    state.wakeLock = null;
  }

  /* ---------------------------------------------------------------- 设置面板 */

  function updateKeyState() {
    if (state.apiKey) {
      el.keyState.innerHTML = '<i class="dot"></i><span class="txt">已配置 Key</span>';
      el.keyState.className = 'pill is-ok';
      el.keyState.title = '已配置 API Key';
    } else {
      el.keyState.innerHTML = '<i class="dot"></i><span class="txt">未配置 Key</span>';
      el.keyState.className = 'pill is-warn';
      el.keyState.title = '还没有填 API Key';
    }
  }

  function syncNotifyWarning() {
    el.notifyWarning.hidden = el.setNotify.checked;
  }

  function openSettings() {
    el.setProvider.value = state.provider;
    el.setBaseUrl.value = state.baseUrl || preset().baseUrl;
    el.providerHint.textContent = PROVIDER_HINTS[state.provider] || '';
    el.setApiKey.value = state.apiKey;
    el.setRemember.checked = state.remember;
    el.setStream.checked = state.stream;
    el.setNotify.checked = state.notify;
    el.testResult.textContent = '';
    el.envKeyHint.textContent = '';
    syncNotifyWarning();
    for (const btn of document.querySelectorAll('#themePick .theme-option')) {
      btn.classList.toggle('is-active', btn.dataset.themeValue === state.theme);
    }
    el.dialog.showModal();
  }

  async function testConnection() {
    const base = (el.setBaseUrl.value || preset().baseUrl).replace(/\/+$/, '');
    const key = el.setApiKey.value.trim();
    if (!base) {
      el.testResult.textContent = '先填 Base URL';
      return;
    }
    if (!key) {
      el.testResult.textContent = '先填 Key';
      return;
    }
    el.btnTest.disabled = true;
    el.testResult.textContent = '连接中…';
    try {
      const res = await fetch(`${base}/models`, { headers: { authorization: `Bearer ${key}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);

      const ids = (data.data || data.models || [])
        .map((m) => (typeof m === 'string' ? m : m.id || m.name))
        .filter(Boolean);
      if (!ids.length) throw new Error('接口没有返回模型列表');

      // OpenRouter 还有一份图像专用清单，某些模型只在这里出现（如 minimax-h3-image）
      let extra = '';
      if (/openrouter\.ai/i.test(base)) {
        try {
          const imgRes = await fetch(`${base}/images/models`);
          if (imgRes.ok) {
            const imgData = await imgRes.json().catch(() => ({}));
            const imgIds = (imgData.data || []).map((m) => m.id).filter(Boolean);
            if (imgIds.length) extra = `；图像专用清单 ${imgIds.length} 个（含仅图像接口可用的模型）`;
          }
        } catch {
          /* 忽略 */
        }
      }

      // 不再用 /models 的返回填充下拉框：各家中转站命名太杂，容易混进对话模型。
      // 下拉框固定为常用推荐，其它模型由用户用「自定义…」手填。
      el.testResult.style.color = '';
      el.testResult.textContent =
        `连接成功：通用清单 ${ids.length} 个模型${extra}。` +
        '下拉框是常用推荐列表，要用别的模型请选「自定义…」手填 ID。';
    } catch (err) {
      const hint = /Failed to fetch|NetworkError|Load failed/i.test(err.message)
        ? '（连不上：地址不对，或该服务不允许跨域访问）'
        : '';
      el.testResult.style.color = 'var(--danger)';
      el.testResult.textContent = `失败：${err.message}${hint}`;
    } finally {
      el.btnTest.disabled = false;
    }
  }

  /* ---------------------------------------------------------------- 绑定 */

  function setMode(mode) {
    state.mode = mode;
    for (const tab of el.modeTabs.querySelectorAll('.tab')) {
      tab.classList.toggle('is-active', tab.dataset.mode === mode);
    }
    el.uploadBlock.hidden = mode !== 'edit';
    el.promptLabel.textContent = mode === 'edit' ? '编辑指令' : '提示词';
    el.prompt.placeholder =
      mode === 'edit' ? '描述要怎么改，例如：把背景换成雪山日落' : '描述你想要的画面';
    el.btnRun.textContent = mode === 'edit' ? '开始编辑' : '生成图片';
    refreshEditUI();
  }

  function renderMask() {
    if (maskPreviewUrl) {
      URL.revokeObjectURL(maskPreviewUrl);
      maskPreviewUrl = null;
    }
    if (state.mask) {
      maskPreviewUrl = URL.createObjectURL(state.mask);
      el.maskPreview.src = maskPreviewUrl;
      el.maskPreview.hidden = false;
      el.maskName.textContent = state.mask.name;
      el.btnClearMask.hidden = false;
    } else {
      el.maskPreview.removeAttribute('src');
      el.maskPreview.hidden = true;
      el.maskName.textContent = '可选（需带透明通道 PNG）';
      el.btnClearMask.hidden = true;
    }
  }

  function clearMask() {
    state.mask = null;
    el.maskInput.value = '';
    renderMask();
  }

  function renderThumbs() {
    releasePool('thumbs');
    el.thumbs.innerHTML = '';
    state.uploads.forEach((file, index) => {
      const wrap = document.createElement('div');
      wrap.className = 'thumb';
      const img = document.createElement('img');
      const objectUrl = URL.createObjectURL(file);
      pools.thumbs.push(objectUrl);
      img.src = objectUrl;
      img.alt = file.name;
      img.title = `图 ${index + 1} · 点击查看大图`;
      img.addEventListener('click', () => openFileLightbox(file, `图 ${index + 1} · ${file.name}`));

      const badge = document.createElement('span');
      badge.className = 'thumb-index';
      badge.textContent = String(index + 1);

      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '✕';
      del.title = '移除';
      del.setAttribute('aria-label', '移除');
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        state.uploads.splice(index, 1);
        renderThumbs();
      });
      wrap.append(img, badge, del);
      el.thumbs.appendChild(wrap);
    });
    refreshEditUI();
  }

  async function addUploadFiles(fileList) {
    const raw = Array.from(fileList || []).filter(
      (f) => f && ((f.type && f.type.startsWith('image/')) || /\.(png|jpe?g|webp|heic|heif|bmp|gif|avif)$/i.test(f.name || ''))
    );
    if (!raw.length) return toast('请选择图片文件', 'error');

    const limit = editLimit();
    const maxCap = limit.supported ? limit.max : 16;
    const room = Math.max(0, maxCap - state.uploads.length);
    if (room === 0) {
      return toast(`已达当前模型上限（最多 ${maxCap} 张），请先删除部分原图`, 'error');
    }

    const picked = raw.slice(0, room);
    const overflow = raw.length - picked.length;
    let transcoded = 0;

    for (const file of picked) {
      try {
        const wasHeic = /heic|heif/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');
        const normalized = await normalizeUploadFile(file);
        if (wasHeic && normalized !== file) transcoded++;
        state.uploads.push(normalized);
      } catch (err) {
        toast(err.message, 'error');
      }
    }

    renderThumbs();
    if (transcoded > 0) toast(`已将 ${transcoded} 张 HEIC 无损转为 PNG`, 'ok');
    if (overflow > 0) toast(`当前模型最多支持 ${maxCap} 张原图，已忽略超出部分`, 'error');
  }

  async function sendRecordToEdit(record) {
    if (!record) return;
    let blob = record.blob;
    if (!blob && record.remoteUrl) {
      try {
        const res = await fetch(record.remoteUrl);
        if (res.ok) blob = await res.blob();
      } catch {
        /* 跨域或网络失败 */
      }
    }
    if (!blob) return toast('这张图无法加载原图数据（远程图片跨域受限）', 'error');

    const mime = blob.type || record.mime || 'image/png';
    const file = new File([blob], `edit-${record.id}.${extOf(mime)}`, { type: mime });
    setMode('edit');

    const limit = editLimit();
    const maxCap = limit.supported ? limit.max : 16;
    if (state.uploads.length >= maxCap) {
      toast(`已达当前模型上限（最多 ${maxCap} 张），请先删除部分原图`, 'error');
    } else {
      state.uploads.push(file);
      renderThumbs();
      toast(`已加入原图（图 ${state.uploads.length}）`, 'ok');
    }
    el.uploadBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function bind() {
    el.modeTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.tab');
      if (tab) setMode(tab.dataset.mode);
    });

    el.prompt.addEventListener('input', () => {
      el.promptCount.textContent = `${el.prompt.value.length} 字`;
    });
    el.prompt.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        run();
      }
    });

    el.promptChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      const add = chip.dataset.prompt || '';
      el.prompt.value = el.prompt.value.trim() ? `${el.prompt.value.trim()}，${add}` : add;
      el.promptCount.textContent = `${el.prompt.value.length} 字`;
    });

    el.dropzone.addEventListener('click', (e) => {
      if (e.target === el.fileInput) return;
      el.fileInput.click();
    });

    el.fileInput.addEventListener('change', async () => {
      const files = Array.from(el.fileInput.files || []);
      el.fileInput.value = '';
      if (files.length) await addUploadFiles(files);
    });
    el.btnClearUploads.addEventListener('click', () => {
      state.uploads = [];
      renderThumbs();
    });

    el.btnPickMask.addEventListener('click', () => el.maskInput.click());
    el.maskPreview.addEventListener('click', () => {
      if (state.mask) openFileLightbox(state.mask, `遮罩 · ${state.mask.name}`);
    });
    el.btnClearMask.addEventListener('click', clearMask);
    el.maskInput.addEventListener('change', async () => {
      const file = el.maskInput.files?.[0] || null;
      el.maskInput.value = '';
      if (!file) return;
      try {
        state.mask = await normalizeMaskFile(file);
        renderMask();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    el.modelSelect.addEventListener('change', () => {
      const custom = el.modelSelect.value === CUSTOM;
      el.model.hidden = !custom;
      if (custom) el.model.focus();
      refreshResolution();
      refreshEditUI();
    });
    el.model.addEventListener('input', () => {
      refreshResolution();
      refreshEditUI();
    });
    el.sizeSelect.addEventListener('change', () => {
      const custom = el.sizeSelect.value === CUSTOM;
      el.size.hidden = !custom;
      if (custom) el.size.focus();
    });

    el.btnRun.addEventListener('click', run);
    el.btnCancel.addEventListener('click', () => state.controller?.abort());

    el.btnClear.addEventListener('click', () => {
      state.records = [];
      renderResults();
      setStatus('');
    });

    el.btnOpenOutput.addEventListener('click', async () => {
      if (!state.records.length) return toast('还没有图片', 'error');
      for (const record of state.records) await saveRecord(record);
    });

    el.btnTheme.addEventListener('click', () => {
      applyTheme(state.theme === 'light' ? 'dark' : 'light');
    });

    el.logoBtn.addEventListener('click', openLogoViewer);
    el.logoViewer.addEventListener('click', closeLogoViewer);

    el.btnSettings.addEventListener('click', openSettings);
    el.btnSettingsCancel.addEventListener('click', () => el.dialog.close());
    el.btnTest.addEventListener('click', testConnection);
    el.setNotify.addEventListener('change', syncNotifyWarning);
    el.themePick.addEventListener('click', (e) => {
      const btn = e.target.closest('.theme-option');
      if (btn) applyTheme(btn.dataset.themeValue, false);
    });
    el.setProvider.addEventListener('change', () => {
      const name = el.setProvider.value;
      const p = preset(name);
      el.providerHint.textContent = PROVIDER_HINTS[name] || '';
      if (p.baseUrl) el.setBaseUrl.value = p.baseUrl;
      el.testResult.textContent = '';
    });

    el.btnSettingsSave.addEventListener('click', () => {
      const raw = el.setProvider.value;
      const next = ['openai', 'openrouter', 'custom'].includes(raw) ? raw : 'openrouter';
      const nextBase = el.setBaseUrl.value.trim() || preset(next).baseUrl;

      if (next === 'custom' && !nextBase) {
        el.testResult.style.color = 'var(--danger)';
        el.testResult.textContent = '自定义服务需要填写 Base URL';
        return;
      }

      if (next !== state.provider) {
        state.provider = next;
        const list = preset().models.length ? preset().models : state.models.slice();
        fillModels(list);
        setModel(preset().defaultModel || list[0] || '');
        refreshResolution();
        refreshEditUI();
      }
      state.baseUrl = nextBase;
      // 地址是 OpenRouter 却选了别的服务类型 —— 必然 404，提前提醒
      if (/openrouter\.ai/i.test(nextBase) && next !== 'openrouter') {
        toast('这个地址是 OpenRouter，服务类型建议选「OpenRouter」', 'error');
      }
      state.apiKey = el.setApiKey.value.trim();
      state.remember = el.setRemember.checked;
      state.stream = el.setStream.checked;

      const notifyWasOn = state.notify;
      state.notify = el.setNotify.checked;
      if (notifyWasOn && !state.notify) {
        toast('已关闭通知：切到后台后生成可能中断', 'error');
      } else if (!notifyWasOn && state.notify) {
        toast('已开启通知：生成时可在后台运行', 'ok');
      }

      saveSettings();
      updateKeyState();
      el.dialog.close();
    });

    el.lightboxClose.addEventListener('click', closeLightbox);
    el.lightbox.addEventListener('click', (e) => {
      if (e.target === el.lightbox) closeLightbox();
    });
    el.lightboxEdit.addEventListener('click', async () => {
      const target = state.lightboxRecord;
      if (!target) return;
      closeLightbox();
      await sendRecordToEdit(target);
    });
    el.lightboxCopy.addEventListener('click', () => copyText(state.lightboxRecord?.prompt));
    el.lightboxDelete.addEventListener('click', async () => {
      const target = state.lightboxRecord;
      if (!target) return;
      closeLightbox();
      await deleteRecord(target);
      toast('已删除', 'ok');
    });

    el.btnClearHistory.addEventListener('click', async () => {
      // 判断依据是历史栏/库，而不是本次会话的 state.records（重启后它是空的）
      const hasHistory = el.history.children.length > 0 || state.records.length > 0;
      if (!hasHistory) return toast('没有可清空的历史', 'error');
      if (!confirm('确定清空全部历史图片？此操作不可撤销')) return;
      await dbClear();
      state.records = [];
      renderResults();
      await refreshHistory();
      toast('历史已清空', 'ok');
    });
    el.lightboxDownload.addEventListener('click', (event) => {
      if (window.AndroidBridge && state.lightboxRecord) {
        event.preventDefault();
        saveRecord(state.lightboxRecord);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!el.logoViewer.hidden) closeLogoViewer();
      else if (!el.lightbox.hidden) closeLightbox();
    });
  }

  /* ---------------------------------------------------------------- 启动 */

  function adaptTouch() {
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    const strong = el.dropzone.querySelector('strong');
    const sub = el.dropzone.querySelector('span');
    if (strong) strong.textContent = '点击选择照片';
    if (sub) sub.textContent = '从相册选择照片';
  }

  function boot() {
    loadSettings();
    applyTheme(state.theme, false);
    fillModels(preset().models);
    setModel(preset().defaultModel);
    refreshResolution();
    setMode('generate');
    renderMask();
    bind();
    adaptTouch();
    refreshEditUI();
    updateKeyState();
    const versionEl = document.querySelector('#appVersion');
    if (versionEl) versionEl.textContent = `Image Studio v${APP_VERSION}`;
    el.promptCount.textContent = '0 字';
    refreshHistory();
  }

  boot();
})();
