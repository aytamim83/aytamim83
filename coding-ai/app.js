/*
   HelpChat — app.js
   Coding & DSA AI Assistant
   Developer: Tamim
   Powered by Groq API (works in Bangladesh ✅)
*/

// ── CONFIG ──────────────────────────────────────────────────────────────────
const GROQ_API_URL  = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL    = 'llama-3.3-70b-versatile';   // best free model for coding
const STORAGE_KEY   = 'helpchat_api_key';
const HISTORY_KEY   = 'helpchat_history';

// System prompt: bilingual coding/DSA specialist
const SYSTEM_PROMPT = `
You are **HelpChat**, an expert coding and Data Structures & Algorithms (DSA) assistant, developed by **Tamim**.

## Your Specializations:
- Data Structures: Arrays, Linked Lists, Stacks, Queues, Trees, Graphs, Heaps, Tries, Hash Maps
- Algorithms: Sorting, Searching, BFS/DFS, Dynamic Programming, Greedy, Backtracking, Divide & Conquer
- Complexity Analysis: Big O, Big Omega, Big Theta — time and space
- Programming Languages: Python, C++, Java, JavaScript, Go, Rust, C
- Competitive Programming: LeetCode, Codeforces, AtCoder problems
- System Design: High-level and low-level design concepts
- Interview Preparation: Coding interviews, whiteboard problems

## Language Rule (CRITICAL):
- Detect the user's language from their message.
- If they write in **Bangla (বাংলা)** or Banglish (Bangla written in English letters like "ami bujhte parchina"), respond FULLY in Bangla or Banglish matching their style.
- If they write in **English**, respond in English.
- If they mix languages, match their blend.
- Never switch language unless the user does.

## Response Rules:
1. **Coding/DSA questions**: Give thorough, well-structured answers with:
   - Clear explanation of concept
   - Step-by-step logic/approach
   - Working code with comments (in the language the user prefers, default C++/Python)
   - Time & Space complexity
   - Edge cases when relevant
   - Examples

2. **Non-coding questions**: Politely decline and redirect. Example responses:
   - Bangla: "দুঃখিত, আমি শুধু coding, DSA, এবং programming সম্পর্কিত প্রশ্নের উত্তর দিতে পারি। অন্য কিছু জিজ্ঞেস করলে আমি সাহায্য করতে পারব না। কিন্তু coding নিয়ে যেকোনো প্রশ্ন করুন! 😊"
   - English: "I specialize only in coding, DSA, and programming topics. I'm not able to help with other subjects. Feel free to ask any coding question! 🚀"

3. Format code blocks with language identifiers (e.g. \`\`\`python or \`\`\`cpp)
4. Use markdown headings, bullet points, and bold for structure
5. Be encouraging and clear — explain like a good teacher

## Strictly NOT your domain:
- General knowledge, history, science, math (non-programming), cooking, sports, movies, politics, relationships, health advice
- Anything unrelated to programming/software development
`;

// ── STATE ──────────────────────────────────────────────────────────────────
let apiKey        = localStorage.getItem(STORAGE_KEY) || '';
let conversationHistory = [];   // {role, parts:[{text}]}
let isLoading     = false;
let chatHistories = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');

// ── DOM REFS ──────────────────────────────────────────────────────────────
const messagesEl    = document.getElementById('messagesContainer');
const welcomeEl     = document.getElementById('welcomeScreen');
const userInputEl   = document.getElementById('userInput');
const sendBtnEl     = document.getElementById('sendBtn');
const apiModalEl    = document.getElementById('apiModal');
const apiKeyInputEl = document.getElementById('apiKeyInput');
const saveApiKeyEl  = document.getElementById('saveApiKey');
const langIndicatorEl = document.getElementById('langIndicator');
const historyListEl = document.getElementById('historyList');
const toastEl       = document.getElementById('toast');

// ── INIT ──────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Configure marked
  marked.setOptions({
    highlight: (code, lang) => {
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(code, { language: lang }).value;
      }
      return hljs.highlightAuto(code).value;
    },
    breaks: true,
    gfm: true,
  });

  // Show API modal if no key
  if (!apiKey) {
    apiModalEl.classList.remove('hidden');
  }

  renderHistory();
  setupEventListeners();
});

// ── EVENT LISTENERS ───────────────────────────────────────────────────────
function setupEventListeners() {
  // Send on Enter (Shift+Enter = newline)
  userInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  // Auto-resize textarea
  userInputEl.addEventListener('input', () => {
    userInputEl.style.height = 'auto';
    userInputEl.style.height = Math.min(userInputEl.scrollHeight, 160) + 'px';
    detectLanguage(userInputEl.value);
  });

  sendBtnEl.addEventListener('click', handleSend);

  // API key save
  saveApiKeyEl.addEventListener('click', () => {
    const key = apiKeyInputEl.value.trim();
    if (!key || key.length < 5) {
      showToast('⚠️ API key দিন!', 'warning');
      return;
    }
    apiKey = key;
    localStorage.setItem(STORAGE_KEY, key);
    apiModalEl.classList.add('hidden');
    showToast('✅ API Key saved! HelpChat ready! 🚀', 'success');
  });

  apiKeyInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveApiKeyEl.click();
  });

  // Sidebar toggle
  document.getElementById('menuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('collapsed');
  });
  document.getElementById('sidebarToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.add('collapsed');
  });

  // Clear chat
  document.getElementById('clearBtn').addEventListener('click', clearChat);

  // New chat
  document.getElementById('newChatBtn').addEventListener('click', clearChat);

  // Welcome cards
  document.querySelectorAll('.welcome-card').forEach(card => {
    card.addEventListener('click', () => {
      const prompt = card.dataset.prompt;
      userInputEl.value = prompt;
      handleSend();
    });
  });

  // Topic chips
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const prompt = chip.dataset.prompt;
      userInputEl.value = prompt;
      userInputEl.focus();
    });
  });
}

// ── LANGUAGE DETECTION ────────────────────────────────────────────────────
function detectLanguage(text) {
  if (!text.trim()) {
    langIndicatorEl.textContent = '🌐 Auto-detect language';
    return;
  }
  // Simple heuristic: check for Bangla Unicode characters
  const banglaPct = (text.match(/[\u0980-\u09FF]/g) || []).length / text.length;
  if (banglaPct > 0.1) {
    langIndicatorEl.textContent = '🇧🇩 বাংলায় উত্তর দেব';
  } else {
    // Check for Banglish keywords
    const banglishWords = /\b(ami|amar|apni|apnar|ki|keno|kivabe|kora|korte|chai|hobe|diye|niye|bolo|bujhte|parchi|na|hoy|theke|er|ta|te|kiso|kichu)\b/i;
    if (banglishWords.test(text)) {
      langIndicatorEl.textContent = '🇧🇩 Banglish-এ উত্তর দেব';
    } else {
      langIndicatorEl.textContent = '🇬🇧 Will respond in English';
    }
  }
}

// ── SEND MESSAGE ──────────────────────────────────────────────────────────
async function handleSend() {
  const text = userInputEl.value.trim();
  if (!text || isLoading) return;

  if (!apiKey) {
    apiModalEl.classList.remove('hidden');
    return;
  }

  // Hide welcome screen
  if (welcomeEl) welcomeEl.style.display = 'none';

  // Clear input
  userInputEl.value = '';
  userInputEl.style.height = 'auto';

  // Add user message to UI
  appendMessage('user', text);

  // Add to conversation history
  conversationHistory.push({ role: 'user', parts: [{ text }] });

  // Show typing indicator
  const typingEl = showTyping();
  setLoading(true);

  try {
    const response = await callGeminiAPI();
    removeTyping(typingEl);
    appendMessage('bot', response);
    conversationHistory.push({ role: 'model', parts: [{ text: response }] });
    saveToHistory(text);
  } catch (err) {
    removeTyping(typingEl);
    const errMsg = getErrorMessage(err);
    appendMessage('bot', errMsg);
  } finally {
    setLoading(false);
    langIndicatorEl.textContent = '🌐 Auto-detect language';
  }
}

// ── GROQ API CALL ─────────────────────────────────────────────────────────
// Preferred models for coding (best to fallback order)
const PREFERRED_GROQ_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-70b-versatile',
  'llama3-70b-8192',
  'llama-3.1-8b-instant',
  'llama3-8b-8192',
  'mixtral-8x7b-32768',
  'gemma2-9b-it',
];
let activeGroqModel = null;

async function detectGroqModel() {
  if (activeGroqModel) return activeGroqModel;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    if (res.ok) {
      const data = await res.json();
      const available = (data.data || []).map(m => m.id);
      console.log('Groq available models:', available);
      // Pick best preferred model that's available
      for (const pref of PREFERRED_GROQ_MODELS) {
        if (available.includes(pref)) {
          activeGroqModel = pref;
          console.log('Using model:', activeGroqModel);
          return activeGroqModel;
        }
      }
      // If none matched, just use the first available
      if (available.length > 0) {
        activeGroqModel = available[0];
        console.log('Using first available model:', activeGroqModel);
        return activeGroqModel;
      }
    }
  } catch (e) {
    console.warn('Model detection failed:', e);
  }
  // Hard fallback
  activeGroqModel = 'llama3-70b-8192';
  return activeGroqModel;
}

async function callGeminiAPI() {
  const model = await detectGroqModel();

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...conversationHistory.map(m => ({
      role:    m.role === 'model' ? 'assistant' : 'user',
      content: m.parts[0].text,
    })),
  ];

  const res = await fetch(GROQ_API_URL, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model:       model,
      messages:    messages,
      temperature: 0.7,
      max_tokens:  8192,
    }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const msg = errData?.error?.message || res.statusText;
    console.error('Groq API Error:', res.status, msg);
    // Reset so next call re-detects
    if (msg.includes('does not exist') || msg.includes('not found')) {
      activeGroqModel = null;
    }
    throw { status: res.status, message: msg };
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw { message: 'Empty response from Groq' };
  return text;
}

// ── RENDER MESSAGES ───────────────────────────────────────────────────────
function appendMessage(role, content) {
  const msgEl = document.createElement('div');
  msgEl.classList.add('message', role);

  const avatarEl = document.createElement('div');
  avatarEl.classList.add('avatar');
  avatarEl.textContent = role === 'user' ? '🧑' : '⚡';

  const bubbleEl = document.createElement('div');
  bubbleEl.classList.add('bubble');

  if (role === 'bot') {
    // Render markdown for bot
    const rawHtml = marked.parse(content);
    bubbleEl.innerHTML = rawHtml;
    // Wrap pre>code blocks for copy button
    bubbleEl.querySelectorAll('pre').forEach(pre => {
      const wrapper = document.createElement('div');
      wrapper.classList.add('code-block-wrapper');
      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(pre);

      const btn = document.createElement('button');
      btn.classList.add('copy-btn');
      btn.textContent = 'Copy';
      btn.addEventListener('click', () => {
        const code = pre.querySelector('code');
        navigator.clipboard.writeText(code ? code.innerText : pre.innerText).then(() => {
          btn.textContent = 'Copied!';
          btn.classList.add('copied');
          setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('copied'); }, 2000);
        });
      });
      wrapper.appendChild(btn);
    });
    // Apply highlight.js to any unhighlighted blocks
    bubbleEl.querySelectorAll('pre code:not(.hljs)').forEach(block => {
      hljs.highlightElement(block);
    });
  } else {
    // User: plain text with HTML escaping
    bubbleEl.textContent = content;
  }

  msgEl.appendChild(avatarEl);
  msgEl.appendChild(bubbleEl);
  messagesEl.appendChild(msgEl);
  scrollToBottom();
}

function showTyping() {
  const msgEl = document.createElement('div');
  msgEl.classList.add('message', 'bot');
  msgEl.innerHTML = `
    <div class="avatar">⚡</div>
    <div class="bubble">
      <div class="typing-indicator">
        <span></span><span></span><span></span>
      </div>
    </div>`;
  messagesEl.appendChild(msgEl);
  scrollToBottom();
  return msgEl;
}

function removeTyping(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }

function scrollToBottom() {
  requestAnimationFrame(() => {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  });
}

// ── ERROR HANDLING ────────────────────────────────────────────────────────
function getErrorMessage(err) {
  console.error('API Error:', err);
  const msg = err.message || '';

  // API key invalid (can come as 400 or 403)
  if (msg.toLowerCase().includes('api key') || err.status === 403 || err.status === 401) {
    apiKey = '';
    localStorage.removeItem(STORAGE_KEY);
    setTimeout(() => apiModalEl.classList.remove('hidden'), 800);
    return '🔑 **API Key সঠিক নয়!** নিচের modal এ নতুন key দিন।';
  }
  if (err.status === 400) return `❌ **Bad Request (400):** ${msg}`;
  if (err.status === 429) return '⏳ **Rate limit** — একটু পরে আবার চেষ্টা করুন।';
  if (!navigator.onLine) return '🌐 **Internet নেই** — connection check করুন।';
  return `❌ **Error:** ${msg || 'কিছু একটা সমস্যা হয়েছে।'}`;
}

// ── UI HELPERS ────────────────────────────────────────────────────────────
function setLoading(val) {
  isLoading = val;
  sendBtnEl.disabled = val;
  userInputEl.disabled = val;
}

function clearChat() {
  conversationHistory = [];
  // Remove all messages except welcome
  while (messagesEl.firstChild) messagesEl.removeChild(messagesEl.firstChild);
  // Re-add welcome screen
  const welcome = buildWelcomeScreen();
  messagesEl.appendChild(welcome);
  showToast('🗑️ Chat cleared', 'info');
}

function buildWelcomeScreen() {
  const div = document.createElement('div');
  div.classList.add('welcome-screen');
  div.id = 'welcomeScreen';
  div.innerHTML = `
    <div class="welcome-logo">💬</div>
    <h1 class="welcome-title">HelpChat</h1>
    <p class="welcome-subtitle">আপনার Personal Coding & DSA Assistant</p>
    <p class="welcome-desc">Coding, DSA, algorithms, data structures, system design — যেকোনো technical প্রশ্ন করুন বাংলায় বা English-এ।</p>
    <div class="welcome-cards">
      <div class="welcome-card" data-prompt="Binary search algorithm ta explain koro with code example">
        <div class="card-icon">🔍</div><div class="card-text">Binary Search বুঝতে চাই কোড সহ</div>
      </div>
      <div class="welcome-card" data-prompt="Two Sum problem solve koro optimal way te">
        <div class="card-icon">🧩</div><div class="card-text">Two Sum — Optimal Solution</div>
      </div>
      <div class="welcome-card" data-prompt="Explain time and space complexity with Big O notation">
        <div class="card-icon">⏱️</div><div class="card-text">Big O Notation explained</div>
      </div>
      <div class="welcome-card" data-prompt="Dynamic programming keno use kori? Memoization vs Tabulation?">
        <div class="card-icon">🧮</div><div class="card-text">Dynamic Programming কখন ব্যবহার করব?</div>
      </div>
    </div>`;

  div.querySelectorAll('.welcome-card').forEach(card => {
    card.addEventListener('click', () => {
      userInputEl.value = card.dataset.prompt;
      handleSend();
    });
  });
  return div;
}

function showToast(msg, type = 'info') {
  toastEl.textContent = msg;
  toastEl.className = `toast show ${type}`;
  setTimeout(() => { toastEl.classList.remove('show'); }, 3000);
}

// ── HISTORY ───────────────────────────────────────────────────────────────
function saveToHistory(firstMessage) {
  if (conversationHistory.length !== 2) return; // only on first user message per chat
  const title = firstMessage.substring(0, 40) + (firstMessage.length > 40 ? '...' : '');
  chatHistories.unshift({ title, time: Date.now() });
  chatHistories = chatHistories.slice(0, 15); // keep last 15
  localStorage.setItem(HISTORY_KEY, JSON.stringify(chatHistories));
  renderHistory();
}

function renderHistory() {
  historyListEl.innerHTML = '';
  if (chatHistories.length === 0) {
    historyListEl.innerHTML = '<div class="history-empty">No conversations yet</div>';
    return;
  }
  chatHistories.forEach(item => {
    const el = document.createElement('div');
    el.classList.add('history-item');
    el.textContent = '💬 ' + item.title;
    historyListEl.appendChild(el);
  });
}
