/* ============================================================
 * 译栈 Translate Desk
 * 一个给 SillyTavern 用的翻译工作台：
 *   上方写原文 → 下方实时预览译文 → 确认后一键插进 ST 的聊天输入框
 *   可选插入「仅译文」或「“译文”（原文）」
 *
 * 引擎：ST 当前模型 / Google 免费接口 / DeepL / OpenAI 兼容接口
 * 不依赖任何打包工具，单文件 + style.css，可直接丢进 third-party。
 * ============================================================ */

const MODULE_NAME = 'translate_desk';
const TAG = '[译栈]';
const VERSION = '0.22.0';
// 发版前把这一行改成你自己的仓库地址；manifest.json 的 homePage 要和它一致（自测会校验）
const REPO_URL = 'https://github.com/Samoye911/st-translate-desk';
const DEFAULT_PAIR_TEMPLATE = '“{translation}”（{original}）';

const LANGUAGES = [
    { code: 'en',    zh: '英语',     name: 'English',             google: 'en',    deepl: 'EN-US' },
    { code: 'ja',    zh: '日语',     name: 'Japanese',            google: 'ja',    deepl: 'JA' },
    { code: 'ko',    zh: '韩语',     name: 'Korean',              google: 'ko',    deepl: 'KO' },
    { code: 'zh-TW', zh: '繁体中文', name: 'Traditional Chinese', google: 'zh-TW', deepl: 'ZH-HANT' },
    { code: 'zh-CN', zh: '简体中文', name: 'Simplified Chinese',  google: 'zh-CN', deepl: 'ZH-HANS' },
    {
        code: 'yue', zh: '粤语', name: '粤语（Cantonese）', google: 'yue', deepl: '',
        note: '写成香港/广东通行的书面粤语：用繁体字，该用 唔、係、咗、哋、嘅、佢、咩 等粤语用字就用，不要写成普通话。',
    },
    { code: 'ru',    zh: '俄语',     name: 'Russian',             google: 'ru',    deepl: 'RU' },
    { code: 'fr',    zh: '法语',     name: 'French',              google: 'fr',    deepl: 'FR' },
    { code: 'de',    zh: '德语',     name: 'German',              google: 'de',    deepl: 'DE' },
    { code: 'es',    zh: '西班牙语', name: 'Spanish',             google: 'es',    deepl: 'ES' },
    { code: 'pt',    zh: '葡萄牙语', name: 'Portuguese',          google: 'pt',    deepl: 'PT-BR' },
    { code: 'it',    zh: '意大利语', name: 'Italian',             google: 'it',    deepl: 'IT' },
    { code: 'pl',    zh: '波兰语',   name: 'Polish',              google: 'pl',    deepl: 'PL' },
    { code: 'nl',    zh: '荷兰语',   name: 'Dutch',               google: 'nl',    deepl: 'NL' },
    { code: 'tr',    zh: '土耳其语', name: 'Turkish',             google: 'tr',    deepl: 'TR' },
    { code: 'uk',    zh: '乌克兰语', name: 'Ukrainian',           google: 'uk',    deepl: 'UK' },
    { code: 'ar',    zh: '阿拉伯语', name: 'Arabic',              google: 'ar',    deepl: 'AR' },
];

const ENGINES = [
    { id: 'st',            zh: 'ST 当前模型（走你自己的 API，不用额外密钥）' },
    { id: 'google',        zh: 'Google 免费接口（浏览器直连，墙内可能连不上）' },
    { id: 'google-server', zh: 'Google（走 ST 服务器，墙内也能用）' },
    { id: 'deepl',         zh: 'DeepL（需要 API Key）' },
    { id: 'openai',        zh: 'OpenAI 兼容接口（自定义地址/密钥）' },
];

// 内置翻译提示词：不出现在设置界面里，想改就改这里
const LLM_PROMPT = [
    '你是一名专业翻译，只做翻译，不做解释。',
    '把用户给的文本翻译成{lang}。',
    '输出要求：',
    '1. 只输出译文本身：不要加引号、不要加「译文：」之类的标签、不要重复原文。',
    '2. 保留原文的换行和段落划分。',
    '3. 人名、地名、专有名词用{lang}里的通用写法。',
    '4. 原文里如果已经混有{lang}的内容，保持原样。',
].join('\n');

const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    ballEnabled: true,
    ballPos: null,                     // { x, y } 归一化坐标（0~1），换窗口大小也不跑偏
    panelTheme: 'light',               // light | dark，面板固定配色，手动切
    engine: 'st',
    sourceLang: 'auto',                // auto | yue（粤语原文 → 转写目标语言）
    targetLang: 'en',
    styleHint: '',                     // 留空 = 普通机翻
    useContext: false,                 // 勾上才把最近对话塞进提示词
    closeAfterInsert: true,            // 插入后收起面板（手机上和键盘抢位置，默认开）
    importDraft: false,                // 打开面板时带入聊天输入框里的草稿（默认关）
    insertMode: 'cursor',              // cursor | replace | append
    pairTemplate: '',                  // 留空就用 DEFAULT_PAIR_TEMPLATE（设置页显示灰色占位）
    hotkey: true,
    updateAvailable: false,
    updateVersion: '',
    updateCheckAt: 0,
    deeplKey: '',
    deeplPlan: 'free',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiKey: '',
    openaiModel: 'gpt-4o-mini',
});

const state = {
    inited: false,
    busy: false,
};

/* ============================================================
 * 基础工具
 * ============================================================ */

function getContext() {
    return globalThis.SillyTavern?.getContext?.() ?? null;
}

function qs(id) {
    return document.getElementById(id);
}

function findLang(code) {
    return LANGUAGES.find(l => l.code === code) ?? LANGUAGES[0];
}

/* ---------- 面板主题：固定浅色 / 深色，手动切换 ---------- */

/** 把当前 panelTheme 应用到面板和悬浮球上 */
function applyPanelTheme() {
    let theme = 'light';
    try {
        theme = getSettings().panelTheme === 'dark' ? 'dark' : 'light';
    } catch { /* 上下文还没就绪 */ }

    for (const id of ['td_panel', 'td_ball']) {
        const element = qs(id);
        if (!element) {
            continue;
        }
        element.classList.toggle('td-theme-light', theme === 'light');
        element.classList.toggle('td-theme-dark', theme === 'dark');
    }

    const toggle = qs('td_theme_toggle');
    if (toggle) {
        // 浅色时显示月亮（点一下变深色），深色时显示太阳
        toggle.innerHTML = theme === 'light'
            ? '<i class="fa-solid fa-moon"></i>'
            : '<i class="fa-solid fa-sun"></i>';
        toggle.title = theme === 'light' ? '切换成深色' : '切换成浅色';
    }
}

function togglePanelTheme() {
    const settings = getSettings();
    settings.panelTheme = settings.panelTheme === 'dark' ? 'light' : 'dark';
    saveSettings();
    applyPanelTheme();
    syncSettingsUI();
}

/** 取最近几条对话，只给模型判断语气用（提示词里明确要求不要翻译它） */
function collectContextSnippet(maxMessages = 4, maxChars = 240) {
    const ctx = getContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    const userName = ctx?.name1 || '我';
    const characterName = ctx?.name2 || '角色';
    return chat
        .filter(message => typeof message?.mes === 'string' && message.mes.trim())
        .slice(-maxMessages)
        .map(message => {
            const who = message.is_user ? userName : (message.name || characterName);
            const text = message.mes.replace(/\s+/g, ' ').trim().slice(0, maxChars);
            return `${who}：${text}`;
        })
        .join('\n');
}

/** 源语言是粤语时，得明确要求「转写」，否则模型容易当成中文原样放过 */
function sourceInstruction(settings) {
    if (settings?.sourceLang !== 'yue') {
        return '';
    }
    return '原文是粤语（口语或书面粤语）。先理解意思，再转写成目标语言：如果目标是中文，输出标准普通话书面语，'
        + '不要保留 唔、係、咗、哋、嘅、佢、咩 等粤语用字，也不要逐字硬译。'
        + '上面「原文里如果已经混有目标语言的内容，保持原样」这一条对粤语原文不适用。';
}

/**
 * 拼系统提示词。
 * 什么都没填 = 只有基础翻译要求（普通机翻），不额外加语境、不烧多余 token。
 */
function buildPrompt(lang, settings) {
    const parts = [LLM_PROMPT.replaceAll('{lang}', lang.name)];
    const sourceNote = sourceInstruction(settings);
    if (sourceNote) {
        parts.push(sourceNote);
    }
    if (lang.note) {
        parts.push(lang.note);
    }

    const hint = String(settings?.styleHint ?? '').trim();
    if (hint) {
        parts.push(`用户指定的翻译要求（优先遵守）：${hint}`);
    }

    if (settings?.useContext) {
        const snippet = collectContextSnippet();
        if (snippet) {
            parts.push(`【当前对话语境，只用来判断人物关系和语气，不要翻译或复述它】\n${snippet}`);
            const isJa = lang.code === 'ja';
            const isKo = lang.code === 'ko';
            if (isJa || isKo) {
                parts.push(
                    `敬语等级：根据上面的对话语境判断人物关系与场合，自然选择${isJa ? ' です・ます 敬体或 常体（だ・である）' : ' 존댓말 或 반말'}，全篇保持一致；语境不足时用中性礼貌体。`,
                );
            } else {
                parts.push('语气：根据上面的对话语境选择正式或口语化的表达，全篇保持一致。');
            }
        }
    }

    return parts.join('\n');
}

function getSettings() {
    const ctx = getContext();
    if (!ctx?.extensionSettings) {
        throw new Error('SillyTavern 上下文不可用');
    }
    if (!ctx.extensionSettings[MODULE_NAME]) {
        ctx.extensionSettings[MODULE_NAME] = structuredClone(DEFAULT_SETTINGS);
    }
    const settings = ctx.extensionSettings[MODULE_NAME];
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (!Object.hasOwn(settings, key)) {
            settings[key] = structuredClone(DEFAULT_SETTINGS[key]);
        }
    }
    return settings;
}

function saveSettings() {
    const ctx = getContext();
    if (typeof ctx?.saveSettingsDebounced === 'function') {
        ctx.saveSettingsDebounced();
    } else if (typeof ctx?.saveSettings === 'function') {
        ctx.saveSettings();
    }
}

function toast(kind, message) {
    const t = globalThis.toastr;
    if (t?.error && kind === 'error') {
        t.error(message, '译栈');
    } else if (t?.success && kind === 'success') {
        t.success(message, '译栈');
    }
    if (!t) {
        console[kind === 'error' ? 'error' : 'log'](TAG, message);
    }
}

function toastError(message) {
    toast('error', message);
}

function toastSuccess(message) {
    toast('success', message);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } catch (error) {
        if (error?.name === 'AbortError') {
            throw new Error(`请求超时（${Math.round(timeoutMs / 1000)} 秒）`);
        }
        if (/Failed to fetch|NetworkError|Load failed/i.test(String(error?.message))) {
            throw new Error('请求发不出去：可能是浏览器 CORS 限制或网络不通（可换引擎试试）');
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

/** 按段落切块，避免单次请求过长 */
function chunkText(text, limit = 1200) {
    if (text.length <= limit) {
        return [text];
    }
    const units = text.match(/[^\n]+\n*|\n+/g) ?? [text];
    const chunks = [];
    let buffer = '';
    const flush = () => {
        if (buffer) {
            chunks.push(buffer);
            buffer = '';
        }
    };
    for (const unit of units) {
        if (unit.length > limit) {
            flush();
            for (let i = 0; i < unit.length; i += limit) {
                chunks.push(unit.slice(i, i + limit));
            }
            continue;
        }
        if ((buffer + unit).length > limit) {
            flush();
        }
        buffer += unit;
    }
    flush();
    return chunks.filter(c => c.trim().length > 0);
}

/** 清理模型输出里常见的包装 */
function tidyOutput(raw) {
    let out = String(raw ?? '').trim();
    if (!out) {
        throw new Error('引擎返回了空内容');
    }
    out = out.replace(/^```[a-zA-Z]*\n?/, '').replace(/\n?```$/, '').trim();
    out = out.replace(/^(译文|翻译结果|翻译|Translation|Translated text)\s*[:：]\s*/i, '');
    const wrappers = [
        ['"', '"'], ['“', '”'], ['「', '」'], ['『', '』'], ['**', '**'],
    ];
    for (const [open, close] of wrappers) {
        if (out.length > open.length + close.length && out.startsWith(open) && out.endsWith(close)) {
            out = out.slice(open.length, out.length - close.length).trim();
            break;
        }
    }
    return out;
}

/* ============================================================
 * 翻译引擎
 * ============================================================ */

async function translateWithSTModel(text, lang, settings) {
    const ctx = getContext();
    const systemPrompt = buildPrompt(lang, settings);
    const responseLength = Math.min(4000, Math.max(256, Math.ceil(text.length * 2.2)));

    if (typeof ctx?.generateRaw === 'function') {
        try {
            const raw = await ctx.generateRaw({ prompt: text, systemPrompt, responseLength });
            return tidyOutput(raw);
        } catch (error) {
            if (typeof ctx.generateQuietPrompt !== 'function') {
                throw error;
            }
            console.warn(TAG, 'generateRaw 失败，改用 generateQuietPrompt', error);
        }
    }

    if (typeof ctx?.generateQuietPrompt === 'function') {
        const raw = await ctx.generateQuietPrompt({
            quietPrompt: `${systemPrompt}\n\n----- 待翻译原文 -----\n${text}`,
            quietName: 'Translator',
            responseLength,
        });
        return tidyOutput(raw);
    }

    throw new Error('当前 ST 版本缺少 generateRaw，请升级 SillyTavern');
}

async function translateWithGoogle(text, lang, settings) {
    const sourceCode = settings?.sourceLang === 'yue' ? 'yue' : 'auto';
    const chunks = chunkText(text, 1200);
    const results = [];
    for (const chunk of chunks) {
        const url = 'https://translate.googleapis.com/translate_a/single'
            + `?client=gtx&sl=${sourceCode}&tl=${encodeURIComponent(lang.google)}&dt=t`
            + `&q=${encodeURIComponent(chunk)}`;
        const response = await fetchWithTimeout(url, {}, 20000);
        if (!response.ok) {
            throw new Error(`Google 接口返回 ${response.status}`);
        }
        const data = await response.json();
        const segment = Array.isArray(data?.[0])
            ? data[0].map(part => part?.[0] ?? '').join('')
            : '';
        if (!segment.trim()) {
            throw new Error('Google 返回空译文');
        }
        results.push(segment.trim());
    }
    return results.join('\n');
}

/**
 * 走 ST 自己的 /api/translate/google——请求由**服务器**发出。
 * 浏览器在墙内连不上 Google 时，只要服务器在境外/香港就能用。
 */
function extractTranslatedText(data) {
    if (!data) {
        return '';
    }
    if (typeof data === 'string') {
        return data.trim();
    }
    for (const key of ['translatedText', 'translation', 'text', 'result', 'output']) {
        const value = data[key];
        if (typeof value === 'string' && value.trim()) {
            return value.trim();
        }
    }
    if (Array.isArray(data.translations) && typeof data.translations[0]?.text === 'string') {
        return data.translations[0].text.trim();
    }
    // 有的版本直接透传 Google 原始数组：[[["译文","原文"], ...]]
    if (Array.isArray(data?.[0])) {
        const joined = data[0]
            .map(part => (Array.isArray(part) ? part[0] : ''))
            .filter(Boolean)
            .join('');
        if (joined.trim()) {
            return joined.trim();
        }
    }
    return '';
}

async function translateWithSTServer(text, lang) {
    const ctx = getContext();
    const headers = { 'Content-Type': 'application/json', ...(ctx?.getRequestHeaders?.() ?? {}) };
    const results = [];
    for (const chunk of chunkText(text, 1500)) {
        const response = await fetchWithTimeout('/api/translate/google', {
            method: 'POST',
            headers,
            body: JSON.stringify({ text: chunk, lang: lang.google }),
        }, 30000);
        if (response.status === 404) {
            throw new Error('这版 ST 没有 /api/translate/google 接口，升级 ST 或换引擎');
        }
        if (!response.ok) {
            throw new Error(`ST 服务器翻译失败（${response.status}）`);
        }

        // ST 这个接口返回的是**纯文本**（不是 JSON），所以先读 text；
        // 若某些版本返回 JSON，再尝试按 JSON 解析。
        const raw = String(await response.text()).trim();
        let translated = raw;
        if (raw.startsWith('{') || raw.startsWith('[')) {
            try {
                const parsed = JSON.parse(raw);
                translated = extractTranslatedText(parsed) || raw;
            } catch {
                /* 不是 JSON，就当纯文本用 */
            }
        }

        if (!translated) {
            console.warn(TAG, '服务器翻译返回为空：', raw.slice(0, 300));
            throw new Error('ST 服务器返回空译文');
        }
        results.push(translated);
    }
    return results.join('\n');
}

async function translateWithDeepL(text, lang, settings) {
    if (!lang.deepl) {
        throw new Error(`DeepL 不支持${lang.zh}，换「ST 当前模型」或「Google 免费接口」`);
    }
    const key = String(settings.deeplKey || '').trim();
    if (!key) {
        throw new Error('还没填 DeepL API Key（扩展设置 → DeepL）');
    }
    const endpoint = settings.deeplPlan === 'pro'
        ? 'https://api.deepl.com/v2/translate'
        : 'https://api-free.deepl.com/v2/translate';

    const results = [];
    for (const chunk of chunkText(text, 1200)) {
        const body = new URLSearchParams();
        body.set('text', chunk);
        body.set('target_lang', lang.deepl);
        body.set('preserve_formatting', '1');
        const response = await fetchWithTimeout(endpoint, {
            method: 'POST',
            headers: {
                'Authorization': `DeepL-Auth-Key ${key}`,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body,
        }, 30000);
        if (!response.ok) {
            const detail = await response.text().catch(() => '');
            throw new Error(`DeepL 返回 ${response.status}${detail ? `：${detail.slice(0, 160)}` : ''}`);
        }
        const data = await response.json();
        const translated = (data?.translations ?? []).map(item => item.text).join('\n');
        if (!translated.trim()) {
            throw new Error('DeepL 返回空译文');
        }
        results.push(translated.trim());
    }
    return results.join('\n');
}

async function translateWithOpenAI(text, lang, settings) {
    const baseUrl = String(settings.openaiBaseUrl || '').trim().replace(/\/+$/, '');
    if (!baseUrl) {
        throw new Error('还没填接口地址（扩展设置 → OpenAI 兼容接口）');
    }
    const url = /\/chat\/completions$/.test(baseUrl) ? baseUrl : `${baseUrl}/chat/completions`;
    const headers = { 'Content-Type': 'application/json' };
    const key = String(settings.openaiKey || '').trim();
    if (key) {
        headers['Authorization'] = `Bearer ${key}`;
    }

    const results = [];
    for (const chunk of chunkText(text, 3000)) {
        const response = await fetchWithTimeout(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                model: settings.openaiModel,
                temperature: 0.2,
                messages: [
                    { role: 'system', content: buildPrompt(lang, settings) },
                    { role: 'user', content: chunk },
                ],
            }),
        }, 60000);
        if (!response.ok) {
            const detail = await response.text().catch(() => '');
            throw new Error(`接口返回 ${response.status}${detail ? `：${detail.slice(0, 160)}` : ''}`);
        }
        const data = await response.json();
        const content = data?.choices?.[0]?.message?.content;
        if (!content || !String(content).trim()) {
            throw new Error('接口返回空译文');
        }
        results.push(tidyOutput(content));
    }
    return results.join('\n');
}

/**
 * 统一入口
 * @param {string} text 原文
 * @param {string} [langCode] 目标语言代码
 * @returns {Promise<string>} 译文
 */
async function translateText(text, langCode) {
    const source = String(text ?? '').trim();
    if (!source) {
        throw new Error('没有要翻译的内容');
    }
    const settings = getSettings();
    const lang = findLang(langCode || settings.targetLang);

    switch (settings.engine) {
        case 'google':
            return translateWithGoogle(source, lang, settings);
        case 'google-server':
            return translateWithSTServer(source, lang);
        case 'deepl':
            return translateWithDeepL(source, lang, settings);
        case 'openai':
            return translateWithOpenAI(source, lang, settings);
        case 'st':
        default:
            return translateWithSTModel(source, lang, settings);
    }
}

const ENGINE_SHORT_LABELS = {
    st: 'ST 当前模型',
    google: 'Google',
    'google-server': 'Google（服务器）',
    deepl: 'DeepL',
    openai: 'OpenAI',
};

function engineLabel() {
    const id = getSettings().engine;
    return ENGINE_SHORT_LABELS[id] ?? id;
}

/* ============================================================
 * 插入到聊天输入框
 * ============================================================ */

function renderPair(translation, original) {
    const template = getSettings().pairTemplate || DEFAULT_PAIR_TEMPLATE;
    return template
        .replaceAll('{translation}', translation)
        .replaceAll('{original}', original);
}

function insertIntoChatBox(text) {
    const textarea = qs('send_textarea');
    if (!textarea) {
        toastError('没找到聊天输入框（#send_textarea），可能界面版本不匹配');
        return false;
    }
    const settings = getSettings();
    const value = textarea.value ?? '';
    let caret = 0;

    if (settings.insertMode === 'replace' || value.trim() === '') {
        textarea.value = text;
        caret = text.length;
    } else if (settings.insertMode === 'append') {
        textarea.value = value.replace(/[\s\u3000]+$/, '') + (value.trim() ? '\n' : '') + text;
        caret = textarea.value.length;
    } else {
        const start = textarea.selectionStart ?? value.length;
        const end = textarea.selectionEnd ?? start;
        textarea.value = value.slice(0, start) + text + value.slice(end);
        caret = start + text.length;
    }

    try {
        textarea.setSelectionRange(caret, caret);
    } catch { /* 某些浏览器对隐藏元素会抛错，忽略 */ }

    // 原生 input 事件就够：ST 用 jQuery .on('input') 绑定，底层同样是 addEventListener
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();
    globalThis.autoResizeSendTextarea?.();
    return true;
}

/* ============================================================
 * 面板 UI
 * ============================================================ */

function panelHtml() {
    const langOptions = LANGUAGES
        .map(l => `<option value="${l.code}">${l.zh}</option>`)
        .join('');
    return `
<div class="td-head">
    <div class="td-badge"><i class="fa-solid fa-language"></i></div>
    <div class="td-title">译栈</div>
    <div class="td-tools">
        <div class="td-lang">
            <i class="fa-solid fa-globe td-lang-icon"></i>
            <select id="td_lang" title="目标语言">${langOptions}</select>
        </div>
        <div id="td_style_chip" class="td-chip" title="语气 / 敬语" role="button" tabindex="0">
            <i class="fa-solid fa-sliders"></i><span id="td_style_chip_text">语气</span>
        </div>
        <div id="td_theme_toggle" class="td-icon-btn" title="切换成深色"><i class="fa-solid fa-moon"></i></div>
        <div id="td_close" class="td-icon-btn" title="关闭（Esc）"><i class="fa-solid fa-xmark"></i></div>
    </div>
</div>
<div class="td-body">
    <div id="td_style_strip" class="td-style-strip td-hidden">
        <input id="td_style_input" class="td-style-input" type="text"
            placeholder="留空即普通机翻">
        <label class="td-style-check" for="td_style_context">
            <input id="td_style_context" type="checkbox">
            <span>参考最近对话</span>
        </label>
    </div>
    <div class="td-field">
        <div class="td-label">
            <span>原文</span>
            <span class="td-count" id="td_count">0 字</span>
        </div>
        <textarea id="td_src" class="td-textarea" placeholder="在这里写要翻译的内容…"></textarea>
    </div>
    <div class="td-tools-row">
        <button id="td_run" class="td-btn td-btn-primary" type="button">
            <i class="fa-solid fa-wand-magic-sparkles"></i><span>翻译</span><span class="td-kbd">Ctrl ↵</span>
        </button>
        <button id="td_clear" class="td-btn" type="button">清空</button>
        <div id="td_status" class="td-status"></div>
    </div>
    <div class="td-field">
        <div class="td-label">
            <span>译文</span>
            <span class="td-hint">可以直接改</span>
        </div>
        <textarea id="td_out" class="td-textarea" placeholder="译文会出现在这里"></textarea>
    </div>
</div>
<div class="td-foot">
    <button id="td_insert_only" class="td-btn td-btn-primary" type="button">
        <i class="fa-solid fa-arrow-right-to-bracket"></i><span>插入译文</span>
    </button>
    <button id="td_insert_pair" class="td-btn" type="button">插入双语对照</button>
    <button id="td_copy" class="td-icon-btn td-copy" type="button" title="复制译文"><i class="fa-regular fa-copy"></i></button>
</div>`;
}

function updateCharCount() {
    const node = qs('td_count');
    if (!node) {
        return;
    }
    const length = qs('td_src')?.value.length ?? 0;
    node.textContent = `${length} 字`;
}

function setStatus(message, isError = false) {
    const node = qs('td_status');
    if (!node) {
        return;
    }
    node.textContent = message;
    node.classList.toggle('td-status-error', isError);
}

function isPanelOpen() {
    const panel = qs('td_panel');
    return !!panel && !panel.classList.contains('td-hidden');
}

function positionPanel() {
    const panel = qs('td_panel');
    if (!panel || panel.classList.contains('td-hidden')) {
        return;
    }

    // 关键：position: fixed 的坐标是「布局视口」，而 iOS 上弹出键盘 / 收地址栏时，
    // 视觉视口（visualViewport）比布局视口小。两者要分开用，否则面板会被算到看不见的地方。
    const visual = window.visualViewport;
    const layoutWidth = Math.round(window.innerWidth || 1280);
    const layoutHeight = Math.round(window.innerHeight || 800);
    const visibleTop = Math.max(0, Math.round(visual?.offsetTop ?? 0));
    const visibleHeight = Math.max(200, Math.round(visual?.height ?? layoutHeight));
    const visibleBottom = Math.min(layoutHeight, visibleTop + visibleHeight);
    const keyboardOpen = layoutHeight - visibleHeight > 140;

    const margin = BALL_MARGIN;
    const gap = 12;

    // 手机上不做任何“计算”：直接钉在可见区顶部，底部给输入条留出空间。
    // 之前按输入条上沿算 bottom，在某些 iOS 设备上会把面板算到屏幕外（表现为闪一下就没了）。
    const narrow = window.matchMedia?.('(max-width: 600px)')?.matches ?? layoutWidth <= 600;
    if (narrow) {
        const width = Math.max(240, Math.min(layoutWidth, Math.round(visual?.width ?? layoutWidth)) - margin * 2);
        const reserved = 120;                     // 底部留给聊天输入条
        const maxHeight = Math.max(200, visibleHeight - reserved);
        panel.style.width = `${width}px`;
        panel.style.left = `${Math.max(margin, Math.round((layoutWidth - width) / 2))}px`;
        panel.style.top = `${visibleTop + margin}px`;
        panel.style.bottom = 'auto';
        panel.style.maxHeight = `${maxHeight}px`;
        return;
    }

    // 宽度跟着聊天输入条走，但不超出可见宽度
    const sendForm = qs('send_form');
    const sendFormRect = sendForm ? sendForm.getBoundingClientRect() : null;
    let width = Math.min(560, layoutWidth - margin * 2);
    if (sendFormRect && sendFormRect.width > 0) {
        width = Math.min(560, Math.max(320, sendFormRect.width - 8));
    }
    width = Math.max(280, Math.min(width, layoutWidth - margin * 2));
    panel.style.width = `${width}px`;

    const ball = qs('td_ball');
    const ballVisible = ball && !ball.classList.contains('td-hidden');
    const ballRect = ballVisible ? ball.getBoundingClientRect() : null;

    let left;
    let anchorY;          // 面板贴着这条线（布局视口坐标）
    let above;

    if (ballRect && ballRect.width > 0) {
        left = ballRect.left + ballRect.width / 2 - width / 2;
        const roomAbove = ballRect.top - gap - visibleTop - margin;
        const roomBelow = visibleBottom - (ballRect.bottom + gap) - margin;
        // 上方放得下 240px 就放上面；否则比较上下空间
        above = roomAbove >= 240 || roomAbove >= roomBelow;
        anchorY = above ? ballRect.top - gap : ballRect.bottom + gap;
    } else {
        const anchorTop = sendFormRect ? sendFormRect.top : visibleBottom - 180;
        left = (sendFormRect?.left ?? margin) + ((sendFormRect?.width ?? width) - width) / 2;
        above = true;
        anchorY = anchorTop - 10;
    }

    // 键盘弹起、球被压在键盘后面：直接贴到可见区底部（也就是键盘上沿）
    if (keyboardOpen && ballRect && ballRect.top > visibleBottom - 40) {
        above = true;
        anchorY = visibleBottom - margin;
    }

    // 锚点必须落在可见区内
    anchorY = Math.max(visibleTop + margin, Math.min(anchorY, visibleBottom - margin));
    left = Math.max(margin, Math.min(left, layoutWidth - width - margin));
    panel.style.left = `${Math.round(left)}px`;

    if (above) {
        // 用 bottom 贴住锚点：内容变高时向上长，不会盖住悬浮球 / 输入条
        panel.style.bottom = `${Math.max(6, layoutHeight - anchorY)}px`;
        panel.style.top = 'auto';
        panel.style.maxHeight = `${Math.max(160, anchorY - visibleTop - margin)}px`;
    } else {
        panel.style.bottom = 'auto';
        panel.style.top = `${Math.max(visibleTop + margin, anchorY)}px`;
        panel.style.maxHeight = `${Math.max(160, visibleBottom - anchorY - margin)}px`;
    }
}

function buildPanel() {
    if (qs('td_panel')) {
        return;
    }
    const panel = document.createElement('div');
    panel.id = 'td_panel';
    panel.className = 'td-panel td-hidden';
    panel.innerHTML = panelHtml();
    document.body.appendChild(panel);

    const langSelect = qs('td_lang');
    langSelect.addEventListener('change', () => {
        const settings = getSettings();
        settings.targetLang = langSelect.value;
        saveSettings();
        syncSettingsUI();
        setStatus(`目标语言：${findLang(langSelect.value).zh}`);
    });

    qs('td_close').addEventListener('click', closePanel);
    qs('td_clear').addEventListener('click', () => {
        qs('td_src').value = '';
        qs('td_out').value = '';
        setStatus('');
        qs('td_src').focus();
    });
    qs('td_run').addEventListener('click', () => {
        void runTranslate();
    });

    qs('td_src').addEventListener('keydown', event => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void runTranslate();
        }
    });

    qs('td_src').addEventListener('input', updateCharCount);
    updateCharCount();

    // iOS 键盘弹出/收起有动画，动画结束后再贴一次位置
    qs('td_src').addEventListener('focus', () => {
        setTimeout(() => positionPanel(), 350);
    });
    qs('td_style_input').addEventListener('focus', () => {
        setTimeout(() => positionPanel(), 350);
    });

    // 面板里的语气设置：和设置页共用同一份 setting
    qs('td_style_chip').addEventListener('click', () => {
        const strip = qs('td_style_strip');
        const showing = !strip.classList.contains('td-hidden');
        strip.classList.toggle('td-hidden', showing);
        qs('td_style_chip').classList.toggle('td-active', !showing);
        if (!showing) {
            qs('td_style_input').focus();
        }
        positionPanel();
    });

    qs('td_style_input').addEventListener('input', () => {
        const settings = getSettings();
        settings.styleHint = qs('td_style_input').value;
        saveSettings();
        syncStyleControls();
    });

    qs('td_style_context').addEventListener('change', () => {
        const settings = getSettings();
        settings.useContext = qs('td_style_context').checked;
        saveSettings();
        syncStyleControls();
    });

    qs('td_theme_toggle').addEventListener('click', () => {
        togglePanelTheme();
        positionPanel();
    });

    qs('td_insert_only').addEventListener('click', () => {
        const translation = qs('td_out').value.trim();
        if (!translation) {
            setStatus('还没有译文', true);
            return;
        }
        if (insertIntoChatBox(translation)) {
            setStatus('已插入');
            toastSuccess('已插入输入框');
            if (getSettings().closeAfterInsert) {
                closePanel();
            }
        }
    });

    qs('td_insert_pair').addEventListener('click', () => {
        const translation = qs('td_out').value.trim();
        const original = qs('td_src').value.trim();
        if (!translation) {
            setStatus('还没有译文', true);
            return;
        }
        if (insertIntoChatBox(renderPair(translation, original))) {
            setStatus('已插入双语');
            toastSuccess('已插入双语对照');
            if (getSettings().closeAfterInsert) {
                closePanel();
            }
        }
    });

    qs('td_copy').addEventListener('click', async () => {
        const translation = qs('td_out').value.trim();
        if (!translation) {
            setStatus('还没有译文', true);
            return;
        }
        try {
            await navigator.clipboard.writeText(translation);
            setStatus('已复制到剪贴板');
        } catch {
            setStatus('复制失败，请手动选中', true);
        }
    });
}

function syncLangSelect() {
    const select = qs('td_lang');
    if (!select) {
        return;
    }
    try {
        select.value = getSettings().targetLang;
    } catch { /* 上下文还没就绪 */ }
}

function openPanel(preset = {}) {
    buildPanel();
    const panel = qs('td_panel');
    if (!panel) {
        return;
    }
    syncLangSelect();
    syncStyleControls();
    if (typeof preset.src === 'string') {
        qs('td_src').value = preset.src;
    }
    if (typeof preset.out === 'string') {
        qs('td_out').value = preset.out;
    }
    panel.classList.remove('td-hidden');
    applyPanelTheme();
    syncLaunchers();
    try {
        positionPanel();
    } catch (error) {
        console.warn(TAG, '定位失败，用默认样式', error);
    }
    ensurePanelVisible();

    // 再等一帧重新定位：同步测量时面板可能还没完成布局，量到 0 就会把位置算崩
    const settle = () => {
        if (!isPanelOpen()) {
            return;
        }
        positionPanel();
        ensurePanelVisible();
    };
    if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(settle);
    } else {
        setTimeout(settle, 16);
    }

    // 可选：面板打开时若原文为空，把聊天输入框里的草稿带过来（默认关，免得平白多出字）
    const sourceBox = qs('td_src');
    if (!sourceBox.value.trim() && getSettings().importDraft) {
        const chatBox = qs('send_textarea');
        const draft = (chatBox?.value ?? '').trim();
        if (draft) {
            sourceBox.value = draft;
        }
    }
    updateCharCount();

    // 手机上不要自动聚焦：一聚焦就弹键盘，面板会被顶跑。
    // 只在有精确指针（鼠标/触控板）的设备上自动聚焦。
    const finePointer = window.matchMedia?.('(pointer: fine)')?.matches ?? true;
    if (finePointer) {
        setTimeout(() => sourceBox.focus(), 40);
    } else {
        setTimeout(() => positionPanel(), 60);
    }
}

/**
 * 打开面板后兜底自检：如果面板没落在可见区里（宽高为 0、跑到屏幕外），
 * 就强制放到安全位置。任何定位逻辑出岔子时，用户至少还能看到面板。
 */
function ensurePanelVisible() {
    const panel = qs('td_panel');
    if (!panel) {
        return;
    }
    const visual = window.visualViewport;
    const viewWidth = Math.round(visual?.width ?? window.innerWidth ?? 390);
    const viewHeight = Math.round(visual?.height ?? window.innerHeight ?? 800);
    const viewTop = Math.round(visual?.offsetTop ?? 0);
    const rect = panel.getBoundingClientRect();
    const degenerate = rect.width < 80 || rect.height < 80;
    const offScreen = rect.bottom < viewTop + 40
        || rect.top > viewTop + viewHeight - 40
        || rect.right < 20
        || rect.left > viewWidth - 20;
    if (!degenerate && !offScreen) {
        return;
    }
    if (!degenerate) {
        console.warn(TAG, '面板不在可见区，回退到安全位置', {
            top: Math.round(rect.top), left: Math.round(rect.left),
            w: Math.round(rect.width), h: Math.round(rect.height),
        });
    }
    const margin = BALL_MARGIN;
    const width = Math.max(240, Math.min(viewWidth, 560) - margin * 2);
    panel.style.width = `${width}px`;
    panel.style.left = `${Math.max(margin, Math.round((window.innerWidth - width) / 2))}px`;
    panel.style.top = `${viewTop + margin}px`;
    panel.style.bottom = 'auto';
    panel.style.maxHeight = `${Math.max(160, viewHeight - margin * 2)}px`;
}

function closePanel() {    const panel = qs('td_panel');
    if (!panel) {
        return;
    }
    panel.classList.add('td-hidden');
    syncLaunchers();
}

function togglePanel() {
    if (isPanelOpen()) {
        closePanel();
        return;
    }
    // 打开前先收掉焦点，避免键盘已经弹着、面板一开就被压在键盘下面
    const active = document.activeElement;
    if (active && typeof active.blur === 'function' && active !== document.body) {
        active.blur();
    }
    openPanel();
}

async function runTranslate() {
    if (state.busy) {
        return;
    }
    const source = qs('td_src')?.value.trim() ?? '';
    if (!source) {
        setStatus('先输入要翻译的内容', true);
        qs('td_src')?.focus();
        return;
    }

    state.busy = true;
    const runButton = qs('td_run');
    qs('td_ball')?.classList.add('td-busy');
    if (runButton) {
        runButton.disabled = true;
        runButton.dataset.originalHtml = runButton.innerHTML;
        runButton.textContent = '翻译中…';
    }
    setStatus('翻译中…');

    try {
        const translation = await translateText(source, getSettings().targetLang);
        const out = qs('td_out');
        if (out) {
            out.value = translation;
        }
        setStatus(engineLabel());
    } catch (error) {
        console.error(TAG, error);
        setStatus(String(error?.message ?? error), true);
        toastError(String(error?.message ?? error));
    } finally {
        state.busy = false;
        qs('td_ball')?.classList.remove('td-busy');
        if (runButton) {
            runButton.disabled = false;
            if (runButton.dataset.originalHtml) {
                runButton.innerHTML = runButton.dataset.originalHtml;
            }
        }
    }
}

/* ============================================================
 * 启动器：悬浮球
 * ============================================================ */

const BALL_SIZE = 46;
const BALL_MARGIN = 10;

function launcherState() {
    let settings = null;
    try {
        settings = getSettings();
    } catch { /* 上下文还没就绪 */ }
    const enabled = settings ? settings.enabled !== false : true;
    return {
        enabled,
        ballOn: enabled && (settings ? settings.ballEnabled !== false : true),
    };
}

function syncLaunchers() {
    const { enabled, ballOn } = launcherState();
    const ball = qs('td_ball');
    if (ball) {
        ball.classList.toggle('td-hidden', !ballOn);
        ball.classList.toggle('td-active', isPanelOpen());
    }
    if (!enabled) {
        // 不能直接调 closePanel()：它会回头再调 syncLaunchers，互相递归到爆栈
        qs('td_panel')?.classList.add('td-hidden');
    }
    syncSettingsControls();
}

function syncSettingsControls() {
    const { enabled, ballOn } = launcherState();
    const master = qs('td_master');
    if (master) {
        master.textContent = enabled ? '停用译栈' : '启用译栈';
    }
    const ballToggle = qs('td_ball_toggle');
    if (ballToggle) {
        ballToggle.textContent = ballOn ? '关闭悬浮球' : '打开悬浮球';
    }
    const version = qs('td_version');
    if (version) {
        version.textContent = `当前版本 v${VERSION}`;
    }
    renderUpdateLink();
}

/* ---------- 悬浮球 ---------- */

function clampBall(x, y) {
    const viewportWidth = window.innerWidth || 1280;
    const viewportHeight = window.innerHeight || 800;
    return {
        x: Math.max(BALL_MARGIN, Math.min(x, viewportWidth - BALL_SIZE - BALL_MARGIN)),
        y: Math.max(BALL_MARGIN, Math.min(y, viewportHeight - BALL_SIZE - BALL_MARGIN)),
    };
}

function setBallPosition(x, y) {
    const ball = qs('td_ball');
    if (!ball) {
        return;
    }
    const position = clampBall(x, y);
    ball.style.left = `${position.x}px`;
    ball.style.top = `${position.y}px`;
    ball.style.right = 'auto';
    ball.style.bottom = 'auto';
}

function defaultBallPosition() {
    const viewportWidth = window.innerWidth || 1280;
    const viewportHeight = window.innerHeight || 800;
    return clampBall(viewportWidth - BALL_SIZE - 22, viewportHeight * 0.78);
}

function restoreBallPosition() {
    let saved = null;
    try {
        saved = getSettings().ballPos;
    } catch { /* ignore */ }
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        const viewportWidth = window.innerWidth || 1280;
        const viewportHeight = window.innerHeight || 800;
        setBallPosition(saved.x * viewportWidth, saved.y * viewportHeight);
        return;
    }
    const fallback = defaultBallPosition();
    setBallPosition(fallback.x, fallback.y);
}

function persistBallPosition() {
    const ball = qs('td_ball');
    if (!ball) {
        return;
    }
    const rect = ball.getBoundingClientRect();
    const viewportWidth = window.innerWidth || 1280;
    const viewportHeight = window.innerHeight || 800;
    try {
        const settings = getSettings();
        settings.ballPos = { x: rect.left / viewportWidth, y: rect.top / viewportHeight };
        saveSettings();
    } catch { /* ignore */ }
}

let ballDrag = null;

function onBallPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) {
        return;
    }
    const ball = event.currentTarget;
    const rect = ball.getBoundingClientRect();
    ballDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: rect.left,
        originY: rect.top,
        moved: false,
        ball,
    };
    ball.classList.add('td-ball-dragging');
    event.preventDefault?.();
}

function onBallPointerMove(event) {
    if (!ballDrag || event.pointerId !== ballDrag.pointerId) {
        return;
    }
    const dx = event.clientX - ballDrag.startX;
    const dy = event.clientY - ballDrag.startY;
    if (!ballDrag.moved && Math.hypot(dx, dy) < 4) {
        return;
    }
    ballDrag.moved = true;
    setBallPosition(ballDrag.originX + dx, ballDrag.originY + dy);
}

function onBallPointerUp(event) {
    if (!ballDrag || event.pointerId !== ballDrag.pointerId) {
        return;
    }
    const { ball, moved } = ballDrag;
    ballDrag = null;
    ball.classList.remove('td-ball-dragging');
    if (moved) {
        persistBallPosition();
        positionPanel();
        return;
    }
    togglePanel();
}

function ensureBall() {
    if (qs('td_ball')) {
        return;
    }
    const ball = document.createElement('div');
    ball.id = 'td_ball';
    ball.className = 'td-ball';
    ball.title = '译栈 · 点一下开关面板，按住可以拖动';
    ball.innerHTML = '<i class="fa-solid fa-language"></i>';
    ball.addEventListener('pointerdown', onBallPointerDown);
    document.body.appendChild(ball);
    restoreBallPosition();
    applyPanelTheme();
    window.addEventListener('pointermove', onBallPointerMove);
    window.addEventListener('pointerup', onBallPointerUp);
    window.addEventListener('pointercancel', onBallPointerUp);
}

/* ============================================================
 * 设置面板
 * ============================================================ */

function settingsHtml() {
    const engineOptions = ENGINES
        .map(e => `<option value="${e.id}">${e.zh}</option>`)
        .join('');
    const langOptions = LANGUAGES
        .map(l => `<option value="${l.code}">${l.zh}</option>`)
        .join('');
    return `
<div class="td-settings">
    <div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>译栈 Translate Desk</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
            <div class="td-ctl">
                <button id="td_master" class="menu_button td-ctl-main" type="button">停用译栈</button>
            </div>
            <div class="td-ctl-row">
                <button id="td_ball_toggle" class="menu_button" type="button">关闭悬浮球</button>
            </div>
            <div class="td-version-row">
                <span class="td-version-left">
                    <span id="td_version">当前版本</span>
                    <span id="td_update_badge" class="td-new-badge td-hidden">有新版本可更新</span>
                </span>
                <span id="td_update" class="td-link" role="button" tabindex="0">检查更新</span>
            </div>
            <div class="td-divider">翻译</div>
            <label class="td-row" for="td_engine">
                <span>翻译引擎</span>
                <select id="td_engine" class="text_pole">${engineOptions}</select>
            </label>
            <div class="td-hint td-hint-tight td-hidden" id="td_engine_hint"></div>
            <label class="td-row" for="td_source_lang">
                <span>源语言</span>
                <select id="td_source_lang" class="text_pole">
                    <option value="auto">自动识别（默认）</option>
                    <option value="yue">粤语（转写成目标语言）</option>
                </select>
            </label>
            <label class="td-row" for="td_target_lang">
                <span>默认目标语言</span>
                <select id="td_target_lang" class="text_pole">${langOptions}</select>
            </label>
            <label class="td-row" for="td_panel_theme">
                <span>面板主题</span>
                <select id="td_panel_theme" class="text_pole">
                    <option value="light">浅色（白底黑字）</option>
                    <option value="dark">深色（黑底白字）</option>
                </select>
            </label>
            <div id="td_register_block">
                <label class="td-row" for="td_style_hint">
                    <span>语气 / 敬语</span>
                    <input id="td_style_hint" class="text_pole" type="text"
                        placeholder="留空即普通机翻，例：韩语半语，语气随意">
                </label>
                <label class="checkbox_label" for="td_use_context">
                    <input id="td_use_context" type="checkbox">
                    <span>带上最近 4 条对话，让模型自己判断敬语等级</span>
                </label>
            </div>
            <label class="td-row" for="td_insert_mode">
                <span>插入方式</span>
                <select id="td_insert_mode" class="text_pole">
                    <option value="cursor">光标处插入</option>
                    <option value="replace">替换整段</option>
                    <option value="append">追加到末尾</option>
                </select>
            </label>
            <label class="checkbox_label" for="td_close_after_insert">
                <input id="td_close_after_insert" type="checkbox">
                <span>插入后自动收起面板（手机上和键盘抢位置，推荐开）</span>
            </label>
            <label class="checkbox_label" for="td_import_draft">
                <input id="td_import_draft" type="checkbox">
                <span>打开面板时带入聊天输入框里的草稿（默认关）</span>
            </label>
            <label class="td-row" for="td_pair_template">
                <span>对照模板</span>
                <input id="td_pair_template" class="text_pole" type="text"
                    placeholder="默认“{translation}”（{original}）">
            </label>
            <div class="td-hint">{translation}=译文占位符，{original}=原文占位符，两边可以换成任意符号，但需要保留占位符</div>
            <label class="checkbox_label" for="td_hotkey">
                <input id="td_hotkey" type="checkbox">
                <span>启用快捷键（Alt+T 开关面板）</span>
            </label>

            <div class="td-divider">DeepL</div>
            <label class="td-row" for="td_deepl_key">
                <span>API Key</span>
                <input id="td_deepl_key" class="text_pole" type="password" autocomplete="off">
            </label>
            <label class="td-row" for="td_deepl_plan">
                <span>套餐</span>
                <select id="td_deepl_plan" class="text_pole">
                    <option value="free">Free（api-free.deepl.com）</option>
                    <option value="pro">Pro（api.deepl.com）</option>
                </select>
            </label>

            <div class="td-divider">OpenAI 兼容接口</div>
            <label class="td-row" for="td_openai_base">
                <span>接口地址</span>
                <input id="td_openai_base" class="text_pole" type="text" placeholder="https://api.openai.com/v1">
            </label>
            <label class="td-row" for="td_openai_key">
                <span>API Key</span>
                <input id="td_openai_key" class="text_pole" type="password" autocomplete="off">
            </label>
            <div class="td-row">
                <span>模型</span>
                <div class="td-inline">
                    <select id="td_openai_model_select" class="text_pole"></select>
                    <button id="td_model_refresh" class="menu_button" type="button"
                        title="从上面的接口地址拉取模型列表">拉取</button>
                </div>
            </div>
            <input id="td_openai_model" class="text_pole td-hidden" type="text"
                placeholder="手动填写模型名，例如 gpt-4o-mini">
            <div class="td-hint td-hint-tight" id="td_model_hint">填好接口地址和 Key 后会自动拉取模型列表。</div>

            <div class="td-row-actions">
                <button id="td_reset" class="menu_button" type="button">恢复默认设置</button>
            </div>
        </div>
    </div>
</div>`;
}

function bindSetting(id, key, type) {
    const node = qs(id);
    if (!node) {
        return;
    }
    const settings = getSettings();
    if (type === 'bool') {
        node.checked = Boolean(settings[key]);
    } else {
        node.value = settings[key] ?? '';
    }
    const eventName = (type === 'bool' || node.tagName === 'SELECT') ? 'change' : 'input';
    node.addEventListener(eventName, () => {
        const current = getSettings();
        current[key] = type === 'bool' ? node.checked : node.value;
        saveSettings();
        onSettingChanged(key);
    });
}

function onSettingChanged(key) {
    if (key === 'targetLang') {
        syncLangSelect();
    }
    if (key === 'engine') {
        syncEngineUI();
    }
    if (key === 'styleHint' || key === 'useContext') {
        syncStyleControls();
    }
    if (key === 'panelTheme') {
        applyPanelTheme();
    }
}

/** 面板里的语气条和设置页里的语气输入框，始终跟同一份 settings 同步 */
function syncStyleControls() {
    let settings;
    try {
        settings = getSettings();
    } catch {
        return;
    }
    const llm = settings.engine === 'st' || settings.engine === 'openai';
    const hint = String(settings.styleHint ?? '').trim();
    const mark = Boolean(hint) || Boolean(settings.useContext);

    const chip = qs('td_style_chip');
    if (chip) {
        chip.classList.toggle('td-hidden', !llm);
        chip.classList.toggle('td-set', mark && !chip.classList.contains('td-active'));
        chip.title = hint ? `语气：${hint}` : '语气 / 敬语';
    }
    const chipText = qs('td_style_chip_text');
    if (chipText) {
        chipText.textContent = hint
            ? (hint.length > 8 ? `${hint.slice(0, 8)}…` : hint)
            : '语气';
    }
    if (!llm) {
        qs('td_style_strip')?.classList.add('td-hidden');
        qs('td_style_chip')?.classList.remove('td-active');
    }

    const panelInput = qs('td_style_input');
    if (panelInput && document.activeElement !== panelInput) {
        panelInput.value = settings.styleHint ?? '';
    }
    const panelCheck = qs('td_style_context');
    if (panelCheck) {
        panelCheck.checked = Boolean(settings.useContext);
    }
    const settingsInput = qs('td_style_hint');
    if (settingsInput && document.activeElement !== settingsInput) {
        settingsInput.value = settings.styleHint ?? '';
    }
    const settingsCheck = qs('td_use_context');
    if (settingsCheck) {
        settingsCheck.checked = Boolean(settings.useContext);
    }
}

/** 语气/敬语只对能听懂指令的 LLM 引擎有意义，Google/DeepL 隐藏这一块 */
function syncEngineUI() {
    let settings;
    try {
        settings = getSettings();
    } catch {
        return;
    }
    const llm = settings.engine === 'st' || settings.engine === 'openai';
    const block = qs('td_register_block');
    if (block) {
        block.classList.toggle('td-hidden', !llm);
    }
    const hint = qs('td_engine_hint');
    if (hint) {
        hint.textContent = llm
            ? ''
            : 'Google / DeepL 不支持语气和敬语控制，切到「ST 当前模型」或「OpenAI 兼容接口」才能用。';
        hint.classList.toggle('td-hidden', llm);
    }
    // 切到 OpenAI 兼容引擎时，顺便把模型列表拉一次
    if (settings.engine === 'openai' && !modelListState.items.length && !modelListState.loading
        && String(settings.openaiBaseUrl || '').trim()) {
        window.setTimeout(() => { void loadOpenAIModels({ silent: true }); }, 300);
    }
    syncStyleControls();
}

function syncSettingsUI() {
    const settings = getSettings();
    const values = {
        td_engine: settings.engine,
        td_source_lang: settings.sourceLang,
        td_target_lang: settings.targetLang,
        td_panel_theme: settings.panelTheme,
        td_style_hint: settings.styleHint,
        td_use_context: settings.useContext,
        td_insert_mode: settings.insertMode,
        td_close_after_insert: settings.closeAfterInsert,
        td_import_draft: settings.importDraft,
        td_pair_template: settings.pairTemplate,
        td_hotkey: settings.hotkey,
        td_deepl_key: settings.deeplKey,
        td_deepl_plan: settings.deeplPlan,
        td_openai_base: settings.openaiBaseUrl,
        td_openai_key: settings.openaiKey,
        td_openai_model: settings.openaiModel,
    };
    for (const [id, value] of Object.entries(values)) {
        const node = qs(id);
        if (!node) {
            continue;
        }
        if (node.type === 'checkbox') {
            node.checked = Boolean(value);
        } else {
            node.value = value ?? '';
        }
    }
    syncModelControls();
    syncEngineUI();
}

/* ---------- OpenAI 兼容接口的模型列表 ---------- */

const modelListState = { items: [], loading: false };

function syncModelControls() {
    const select = qs('td_openai_model_select');
    const input = qs('td_openai_model');
    if (!select || !input) {
        return;
    }
    let current = '';
    try {
        current = String(getSettings()?.openaiModel || '').trim();
    } catch { /* 上下文还没就绪 */ }
    const items = modelListState.items;
    const known = Boolean(current) && items.includes(current);

    select.innerHTML = '';
    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = items.length ? '（选择模型）' : '（未拉取模型列表）';
    select.appendChild(blank);
    for (const id of items) {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = id;
        if (id === current) {
            option.selected = true;
        }
        select.appendChild(option);
    }
    const custom = document.createElement('option');
    custom.value = '__custom__';
    custom.textContent = '自定义…';
    custom.selected = !known;
    select.appendChild(custom);

    input.classList.toggle('td-hidden', known);
    if (!known) {
        input.value = current;
    }
}

async function loadOpenAIModels({ silent = false } = {}) {
    if (modelListState.loading) {
        return;
    }
    let settings;
    try {
        settings = getSettings();
    } catch {
        return;
    }
    const base = String(settings.openaiBaseUrl || '').trim().replace(/\/+$/, '');
    const hint = qs('td_model_hint');
    if (!base) {
        if (hint) {
            hint.textContent = '先填接口地址，再点「拉取」。';
        }
        if (!silent) {
            toastError('先填接口地址');
        }
        return;
    }
    modelListState.loading = true;
    const button = qs('td_model_refresh');
    if (button) {
        button.disabled = true;
    }
    if (hint) {
        hint.textContent = '正在拉取模型列表…';
    }
    try {
        const key = String(settings.openaiKey || '').trim();
        const headers = key ? { Authorization: `Bearer ${key}` } : {};
        const response = await fetchWithTimeout(`${base}/models`, { headers }, 15000);
        if (!response.ok) {
            throw new Error(`接口返回 ${response.status}`);
        }
        const data = await response.json().catch(() => null);
        const raw = Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data?.models)
                ? data.models
                : Array.isArray(data)
                    ? data
                    : [];
        const items = [...new Set(
            raw
                .map(item => (typeof item === 'string' ? item : item?.id))
                .filter(id => typeof id === 'string' && id.trim())
                .map(id => id.trim()),
        )].sort((a, b) => a.localeCompare(b));
        if (!items.length) {
            throw new Error('返回里没有模型');
        }
        modelListState.items = items;
        syncModelControls();
        if (hint) {
            hint.textContent = `已拉取 ${items.length} 个模型，直接选即可；也可以选「自定义…」自己填。`;
        }
        if (!silent) {
            toastSuccess(`已拉取 ${items.length} 个模型`);
        }
    } catch (error) {
        modelListState.items = [];
        syncModelControls();
        const message = `拉取失败（${error?.message ?? error}），可以手动填模型名`;
        if (hint) {
            hint.textContent = `${message}；部分中转站不允许浏览器直连，这种情况只能手填。`;
        }
        if (!silent) {
            toastError(message);
        }
    } finally {
        modelListState.loading = false;
        if (button) {
            button.disabled = false;
        }
    }
}

function mountSettings() {
    if (qs('td_settings_root')) {
        return;
    }
    const host = qs('extensions_settings2') ?? qs('extensions_settings');
    if (!host) {
        console.warn(TAG, '没找到扩展设置容器，设置面板先不挂载');
        return;
    }
    const root = document.createElement('div');
    root.id = 'td_settings_root';
    root.innerHTML = settingsHtml();
    host.appendChild(root);

    bindSetting('td_engine', 'engine', 'text');
    bindSetting('td_source_lang', 'sourceLang', 'text');
    bindSetting('td_target_lang', 'targetLang', 'text');
    bindSetting('td_panel_theme', 'panelTheme', 'text');
    bindSetting('td_style_hint', 'styleHint', 'text');
    bindSetting('td_use_context', 'useContext', 'bool');
    bindSetting('td_insert_mode', 'insertMode', 'text');
    bindSetting('td_close_after_insert', 'closeAfterInsert', 'bool');
    bindSetting('td_import_draft', 'importDraft', 'bool');
    bindSetting('td_pair_template', 'pairTemplate', 'text');
    bindSetting('td_hotkey', 'hotkey', 'bool');
    bindSetting('td_deepl_key', 'deeplKey', 'text');
    bindSetting('td_deepl_plan', 'deeplPlan', 'text');
    bindSetting('td_openai_base', 'openaiBaseUrl', 'text');
    bindSetting('td_openai_key', 'openaiKey', 'text');
    bindSetting('td_openai_model', 'openaiModel', 'text');

    // 模型下拉：选了具体模型就写回设置，选「自定义…」则露出输入框
    qs('td_openai_model_select')?.addEventListener('change', event => {
        const value = String(event.target.value || '');
        const input = qs('td_openai_model');
        if (value === '__custom__') {
            input.classList.remove('td-hidden');
            input.focus();
            return;
        }
        if (!value) {
            return;
        }
        const settings = getSettings();
        settings.openaiModel = value;
        saveSettings();
        input.classList.add('td-hidden');
    });
    qs('td_model_refresh')?.addEventListener('click', () => { void loadOpenAIModels(); });
    qs('td_openai_base')?.addEventListener('change', () => {
        window.setTimeout(() => { void loadOpenAIModels({ silent: true }); }, 600);
    });
    qs('td_openai_key')?.addEventListener('change', () => {
        window.setTimeout(() => { void loadOpenAIModels({ silent: true }); }, 600);
    });
    syncModelControls();
    if (getSettings()?.engine === 'openai' && String(getSettings()?.openaiBaseUrl || '').trim()) {
        window.setTimeout(() => { void loadOpenAIModels({ silent: true }); }, 500);
    }
    syncEngineUI();

    qs('td_master')?.addEventListener('click', () => {
        const settings = getSettings();
        settings.enabled = !settings.enabled;
        saveSettings();
        syncLaunchers();
    });

    qs('td_ball_toggle')?.addEventListener('click', () => {
        const settings = getSettings();
        settings.ballEnabled = !settings.ballEnabled;
        saveSettings();
        if (settings.ballEnabled) {
            ensureBall();
            restoreBallPosition();
        }
        syncLaunchers();
        positionPanel();
    });

    qs('td_update')?.addEventListener('click', () => {
        void onUpdateLinkClick();
    });

    qs('td_reset')?.addEventListener('click', () => {
        const ctx = getContext();
        if (!ctx?.extensionSettings) {
            return;
        }
        ctx.extensionSettings[MODULE_NAME] = structuredClone(DEFAULT_SETTINGS);
        saveSettings();
        syncSettingsUI();
        syncLangSelect();
        ensureBall();
        restoreBallPosition();
        syncLaunchers();
        setStatus('已恢复默认设置');
        toastSuccess('已恢复默认设置');
    });
}

/* ============================================================
 * 检查更新 / 一键更新
 * ============================================================ */

const updateState = { latest: '', needsReload: false };

function extensionFolderName() {
    return String(REPO_URL || '').split('/').filter(Boolean).pop() || '';
}

/** 记录「有新版本」并持久化，让红点跨刷新还在 */
function setUpdateAvailable(available) {
    updateState.available = Boolean(available);
    try {
        const settings = getSettings();
        settings.updateAvailable = Boolean(available);
        // 记下是在哪个版本上发现更新的：升级后旧的提醒自动作废
        settings.updateVersion = available ? VERSION : '';
        saveSettings();
    } catch { /* 上下文还没就绪 */ }
    renderUpdateLink();
}

function renderUpdateLink() {
    const link = qs('td_update');
    const badge = qs('td_update_badge');
    if (badge) {
        let hasNew = Boolean(updateState.latest);
        if (!hasNew) {
            try {
                const settings = getSettings();
                // 只在同一个版本上才认这条提醒，避免升级后还挂着旧提示
                hasNew = Boolean(settings?.updateAvailable) && settings?.updateVersion === VERSION;
            } catch { /* 上下文还没就绪 */ }
        }
        badge.classList.toggle('td-hidden', !hasNew);
        if (hasNew) {
            badge.textContent = updateState.latest && updateState.latest !== 'latest'
                ? `最新版本 v${updateState.latest}`
                : '有新版本可更新';
        }
    }
    if (!link) {
        return;
    }
    if (updateState.needsReload) {
        link.textContent = '刷新页面';
    } else if (updateState.latest === 'latest') {
        link.textContent = '更新到最新';
    } else if (updateState.latest) {
        link.textContent = `更新到 v${updateState.latest}`;
    } else {
        link.textContent = '检查更新';
    }
}

/**
 * 后台静默检查（6 小时一次）：只为了点亮红点，不打扰用户。
 * 走 ST 服务端比对，浏览器连不上 GitHub 也有效。
 */
async function backgroundUpdateCheck() {
    try {
        const settings = getSettings();
        if (settings.enabled === false) {
            return;
        }
        const now = Date.now();
        const last = Number(settings.updateCheckAt ?? 0);
        if (last && now - last < 6 * 60 * 60 * 1000) {
            renderUpdateLink();
            return;
        }
        const server = await checkVersionViaServer();
        if (!server || !server.currentCommitHash) {
            return;
        }
        settings.updateCheckAt = now;
        if (server.isUpToDate) {
            settings.updateAvailable = false;
            saveSettings();
            renderUpdateLink();
            return;
        }
        const tag = await fetchLatestTag().catch(() => '');
        if (tag && tag === VERSION) {
            // 手动覆盖文件部署时，.git 会停在旧提交，但代码其实已经是最新
            settings.updateAvailable = false;
            saveSettings();
            renderUpdateLink();
            return;
        }
        updateState.latest = tag || 'latest';
        settings.updateAvailable = true;
        settings.updateVersion = VERSION;
        saveSettings();
        renderUpdateLink();
        console.log(TAG, '后台检查：发现新版本', tag || '(未知版本号)');
    } catch (error) {
        console.warn(TAG, '后台检查更新失败（忽略）', error);
    }
}

async function onUpdateLinkClick() {
    if (updateState.needsReload) {
        location.reload();
        return;
    }
    if (updateState.latest) {
        await applyUpdate();
        return;
    }
    await checkForUpdates();
}

/**
 * 让 ST 服务端去比对（内部 git fetch），不依赖浏览器能否访问 GitHub。
 * 返回 { isUpToDate, currentCommitHash } 或 null（不是 git 安装）。
 */
async function checkVersionViaServer() {
    const name = extensionFolderName();
    if (!name) {
        return null;
    }
    const ctx = getContext();
    const headers = { 'Content-Type': 'application/json', ...(ctx?.getRequestHeaders?.() ?? {}) };
    for (const global of [false, true]) {
        const response = await fetchWithTimeout('/api/extensions/version', {
            method: 'POST',
            headers,
            body: JSON.stringify({ extensionName: name, global }),
        }, 20000);
        if (response.ok) {
            return await response.json();
        }
        if (response.status === 403) {
            throw new Error('没有权限读取全局扩展状态（需要管理员）');
        }
        if (response.status !== 404) {
            throw new Error(`ST 版本接口返回 ${response.status}`);
        }
    }
    return null;
}

/** 只用来取版本号；拿不到也无所谓（服务端已经告诉我们有没有更新了） */
async function fetchLatestTag() {
    const match = String(REPO_URL || '').match(/github\.com[/:]([^/]+)\/([^/#?]+)/i);
    if (!match) {
        return '';
    }
    const [, owner, name] = match;
    const response = await fetchWithTimeout(
        `https://api.github.com/repos/${owner}/${name}/releases/latest`,
        { headers: { 'Accept': 'application/vnd.github+json' } },
        8000,
    );
    if (!response.ok) {
        return '';
    }
    const data = await response.json();
    return String(data?.tag_name ?? '').replace(/^v/i, '');
}

async function checkForUpdates() {
    setStatus('检查更新中…');

    // 1) 优先让 ST 服务端比对：服务器能连 GitHub 就行，不受浏览器网络限制
    try {
        const server = await checkVersionViaServer();
        if (server && server.currentCommitHash) {
            const shortHash = String(server.currentCommitHash).slice(0, 7);
            if (server.isUpToDate) {
                updateState.latest = '';
                setUpdateAvailable(false);
                setStatus(`已是最新（${shortHash}）`);
                toastSuccess('已是最新');
            } else {
                const tag = await fetchLatestTag().catch(() => '');
                if (tag && tag === VERSION) {
                    updateState.latest = '';
                    setUpdateAvailable(false);
                    setStatus(`已是最新 v${VERSION}`);
                    toastSuccess(`已是最新版本 v${VERSION}`);
                } else {
                    updateState.latest = tag || 'latest';
                    setUpdateAvailable(true);
                    setStatus(tag ? `有新版本 v${tag}（当前 v${VERSION}）` : '有新提交可更新');
                    toastSuccess(tag ? `发现新版本 v${tag}` : '有新提交可更新');
                }
            }
            renderUpdateLink();
            return;
        }
    } catch (error) {
        console.warn(TAG, '服务端版本检查失败，改试 GitHub API', error);
    }

    // 2) 回退：浏览器直连 GitHub（网络被拦时会失败）
    const match = String(REPO_URL || '').match(/github\.com[/:]([^/]+)\/([^/#?]+)/i);
    if (!match) {
        const message = '这个构建没配置更新地址（改 index.js 顶部的 REPO_URL）';
        setStatus(message, true);
        toastError(message);
        return;
    }
    const [, owner, name] = match;
    try {
        const response = await fetchWithTimeout(
            `https://api.github.com/repos/${owner}/${name}/releases/latest`,
            { headers: { 'Accept': 'application/vnd.github+json' } },
            15000,
        );
        if (response.status === 404) {
            throw new Error('仓库还没建好，或者还没发 Release（打个 tag）');
        }
        if (!response.ok) {
            throw new Error(`GitHub 返回 ${response.status}`);
        }
        const data = await response.json();
        const latest = String(data?.tag_name ?? '').replace(/^v/i, '');
        if (!latest) {
            throw new Error('Release 里没有 tag');
        }
        if (latest === VERSION) {
            updateState.latest = '';
            setUpdateAvailable(false);
            setStatus(`已是最新 v${VERSION}`);
            toastSuccess(`已是最新版本 v${VERSION}`);
        } else {
            updateState.latest = latest;
            setUpdateAvailable(true);
            setStatus(`有新版本 v${latest}（当前 v${VERSION}）`);
            toastSuccess(`发现新版本 v${latest}，点右边的「更新到 v${latest}」`);
        }
        renderUpdateLink();
    } catch (error) {
        const message = `检查更新失败：${error?.message ?? error}`;
        setStatus(message, true);
        toastError(`${message}。浏览器连不上 GitHub 时属正常，可在服务器上用 git pull 手动更新。`);
    }
}

/**
 * 调 ST 自己的 /api/extensions/update（内部就是 git pull），
 * 省得用户再去扩展管理点一次 Update。
 */
async function applyUpdate() {
    const name = extensionFolderName();
    if (!name) {
        toastError('没有仓库地址，没法自动更新');
        return;
    }
    const ctx = getContext();
    const headers = { 'Content-Type': 'application/json', ...(ctx?.getRequestHeaders?.() ?? {}) };
    setStatus('正在更新…');
    try {
        // 先试「只给当前用户装」，不行再试「全局装」
        for (const global of [false, true]) {
            const response = await fetchWithTimeout('/api/extensions/update', {
                method: 'POST',
                headers,
                body: JSON.stringify({ extensionName: name, global }),
            }, 120000);
            if (response.ok) {
                const data = await response.json().catch(() => ({}));
                updateState.latest = '';
                updateState.needsReload = true;
                setUpdateAvailable(false);
                renderUpdateLink();
                setStatus('已更新，点「刷新页面」生效');
                toastSuccess(`更新完成${data?.shortCommitHash ? `（${data.shortCommitHash}）` : ''}，刷新页面生效`);
                return;
            }
            if (response.status === 403) {
                throw new Error('没有更新全局扩展的权限（要管理员）');
            }
            if (response.status !== 404) {
                const detail = await response.text().catch(() => '');
                throw new Error(`更新失败 ${response.status}${detail ? `：${detail.slice(0, 120)}` : ''}`);
            }
        }
        throw new Error('没找到 git 装的目录：手动拷的只能覆盖文件，或者删掉后用 GitHub URL 重装一次');
    } catch (error) {
        // 更新失败就把按钮退回「检查更新」，让用户能重新点一次
        updateState.latest = '';
        setUpdateAvailable(true);
        renderUpdateLink();
        const message = String(error?.message ?? error);
        setStatus(message, true);
        toastError(message);
    }
}

/* ============================================================
 * 斜杠命令
 * ============================================================ */

function registerSlashCommands() {
    const ctx = getContext();
    const {
        SlashCommandParser,
        SlashCommand,
        SlashCommandArgument,
        SlashCommandNamedArgument,
        ARGUMENT_TYPE,
    } = ctx ?? {};

    if (!SlashCommandParser?.addCommandObject || !SlashCommand?.fromProps) {
        console.warn(TAG, '当前 ST 不支持 SlashCommandParser，跳过斜杠命令');
        return;
    }

    try {
        SlashCommandParser.addCommandObject(SlashCommand.fromProps({
            name: 'translate-desk',
            aliases: ['trd', '译栈'],
            callback: () => {
                openPanel();
                return '';
            },
            returns: '打开译栈面板',
            helpString: '打开 <code>译栈</code> 翻译面板：上方写原文，下方出译文，确认后插入聊天输入框。',
        }));

        const namedArgumentList = [];
        if (SlashCommandNamedArgument?.fromProps) {
            namedArgumentList.push(SlashCommandNamedArgument.fromProps({
                name: 'lang',
                description: '目标语言代码，例如 en / ja / ko',
                typeList: [ARGUMENT_TYPE.STRING],
            }));
        }

        SlashCommandParser.addCommandObject(SlashCommand.fromProps({
            name: 'tr',
            callback: async (_named, unnamed) => {
                const text = String(unnamed ?? '').trim();
                const langCode = _named?.lang ? String(_named.lang) : undefined;
                if (!text) {
                    openPanel();
                    return '';
                }
                const translation = await translateText(text, langCode);
                openPanel({ src: text, out: translation });
                setStatus(engineLabel());
                return translation;
            },
            namedArgumentList,
            unnamedArgumentList: [
                SlashCommandArgument.fromProps({
                    description: '要翻译的文本；留空则打开面板',
                    typeList: [ARGUMENT_TYPE.STRING],
                    isRequired: false,
                }),
            ],
            returns: '译文',
            helpString: `
                <div>把给定文本翻译成目标语言，结果会显示在译栈面板里，并作为命令返回值。</div>
                <div><strong>示例：</strong>
                    <ul>
                        <li><pre><code class="language-stscript">/tr 今天天气不错</code></pre></li>
                        <li><pre><code class="language-stscript">/tr lang=ja 今天天气不错</code></pre></li>
                    </ul>
                </div>`,
        }));
    } catch (error) {
        console.warn(TAG, '注册斜杠命令失败', error);
    }
}

/* ============================================================
 * 全局快捷键
 * ============================================================ */

function bindGlobalKeys() {
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isPanelOpen()) {
            closePanel();
            return;
        }
        let settings;
        try {
            settings = getSettings();
        } catch {
            return;
        }
        const key = String(event.key ?? '').toLowerCase();
        if (event.altKey && !event.ctrlKey && !event.metaKey && key === 't' && settings.hotkey) {
            event.preventDefault();
            togglePanel();
        }
    });
}

/* ============================================================
 * 启动
 * ============================================================ */

function init() {
    if (state.inited) {
        return;
    }
    ensureBall();
    mountSettings();
    registerSlashCommands();
    bindGlobalKeys();
    syncLaunchers();
    // 后台静默查一次更新（6 小时节流），有更新就在设置页挂个红点
    window.setTimeout(() => { void backgroundUpdateCheck(); }, 6000);
    window.addEventListener('resize', () => {
        restoreBallPosition();
        applyPanelTheme();
        positionPanel();
    });
    // 手机弹出键盘时布局视口不一定变，但视觉视口会变，跟着重新贴一次
    const scheduleReposition = () => {
        if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(() => positionPanel());
        } else {
            positionPanel();
        }
    };
    window.visualViewport?.addEventListener('resize', scheduleReposition);
    window.visualViewport?.addEventListener('scroll', scheduleReposition);
    state.inited = true;
    console.log(TAG, `已就绪 v${VERSION}`);
}

function onAppReady() {
    try {
        init();
    } catch (error) {
        console.error(TAG, '初始化失败', error);
    }
}

function boot() {
    const ctx = getContext();
    if (!ctx) {
        console.warn(TAG, '没拿到 SillyTavern 上下文，稍后重试');
        setTimeout(boot, 800);
        return;
    }
    const readyEvent = ctx.event_types?.APP_READY ?? 'app_ready';
    if (ctx.eventSource?.on) {
        ctx.eventSource.on(readyEvent, onAppReady);
    } else {
        onAppReady();
    }
}

boot();
