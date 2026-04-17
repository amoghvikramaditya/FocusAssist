// Content script - injected into every page
let currentSettings = null;
let currentlyHighlightedElement = null;
let speechUtterance = null;
let isApplying = false;
let lastUrl = window.location.href;

// ─── Utilities ────────────────────────────────────────────────────────────────

function deepMerge(target, source) {
  const result = { ...target };
  for (const key in source) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      result[key] = deepMerge(target[key] || {}, source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

function injectStyle(id, css) {
  if (document.getElementById(id)) return; // already injected, skip
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  document.head.appendChild(style);
}

function removeStyle(id) {
  document.getElementById(id)?.remove();
}

// ─── SVG Color-Blindness Filters ─────────────────────────────────────────────

function injectSvgFilters() {
  if (document.getElementById('focusassit-svg-filters')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'focusassit-svg-filters';
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;';
  svg.innerHTML = `
    <defs>
      <filter id="deuteranopia-filter" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix"
          values="0.367 0.861 -0.228 0 0
                  0.280 0.673  0.047 0 0
                 -0.012 0.043  0.969 0 0
                  0     0      0     1 0"/>
      </filter>
      <filter id="protanopia-filter" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix"
          values="0.152 1.053 -0.205 0 0
                  0.115 0.786  0.099 0 0
                 -0.004 -0.048 1.052 0 0
                  0     0      0     1 0"/>
      </filter>
      <filter id="tritanopia-filter" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix"
          values="1.256 -0.077 -0.179 0 0
                 -0.078  0.931  0.148 0 0
                  0.005  0.691  0.304 0 0
                  0      0      0     1 0"/>
      </filter>
    </defs>
  `;
  document.body.appendChild(svg);
}

// ─── Feature Appliers / Removers ─────────────────────────────────────────────

function applyHighContrast() {
  injectStyle('focusassit-high-contrast', `
    * { background-color: #FFFFFF !important; color: #000000 !important; border-color: #000000 !important; }
    a { color: #0000EE !important; text-decoration: underline !important; }
    button, input[type="button"], input[type="submit"] {
      background-color: #000000 !important; color: #FFFFFF !important; border: 2px solid #000000 !important;
    }
  `);
}

function applyDyslexiaFont() {
  injectStyle('focusassit-dyslexia-font', `
    @import url('https://fonts.googleapis.com/css2?family=Lexend:wght@400;600&display=swap');
    body, body * { font-family: 'Lexend', sans-serif !important; line-height: 1.8 !important; letter-spacing: 0.05em !important; }
  `);
}

function applyFontSize(size) {
  removeStyle('focusassit-font-size');
  injectStyle('focusassit-font-size', `body, body * { font-size: ${size}px !important; }`);
}

function applyColorFilter(filter) {
  removeStyle('focusassit-color-filter');
  injectSvgFilters();
  let filterValue = '';
  switch (filter) {
    case 'deuteranopia': filterValue = 'url(#deuteranopia-filter)'; break;
    case 'protanopia':   filterValue = 'url(#protanopia-filter)';   break;
    case 'tritanopia':   filterValue = 'url(#tritanopia-filter)';   break;
    case 'grayscale':    filterValue = 'grayscale(100%)';           break;
  }
  if (filterValue) {
    injectStyle('focusassit-color-filter', `html { filter: ${filterValue} !important; }`);
  }
}

function applyBackgroundTint(tint) {
  removeStyle('focusassit-bg-tint');
  const tintMap = {
    white: '#FFFFFF', cream: '#FFFBF0', 'light-blue': '#E6F2FF',
    'light-gray': '#F5F5F5', 'light-green': '#F0FFF4'
  };
  const color = tintMap[tint];
  if (color && tint !== 'white') {
    injectStyle('focusassit-bg-tint', `body { background-color: ${color} !important; }`);
  }
}

function applyFontFamily(family) {
  removeStyle('focusassit-font-family');
  const familyMap = {
    opendyslexic: "'Lexend', sans-serif",
    inter: "'Inter', system-ui, sans-serif",
    atkinson: "'Atkinson Hyperlegible', system-ui, sans-serif"
  };
  const fontStack = familyMap[family];
  if (fontStack) {
    injectStyle('focusassit-font-family', `body, body * { font-family: ${fontStack} !important; }`);
  }
}

function applyDistractionFree() {
  injectStyle('focusassit-distraction-free', `
    .ad, [class*="banner"], [id*="popup"], [class*="newsletter"],
    [class*="overlay"], [class*="modal"], .sticky-footer, [class*="sidebar"],
    [class*="advertisement"], [class*="ads"], aside, .related-posts, .comments {
      display: none !important;
    }
  `);
}

function applyPopupBlocker() {
  injectStyle('focusassit-popup-blocker', `
    [style*="position:fixed"], [style*="position: fixed"],
    [style*="position:sticky"], [style*="position: sticky"] {
      display: none !important;
    }
  `);
}

function applyKeyboardNav() {
  injectStyle('focusassit-keyboard-nav', `
    a:focus, button:focus, input:focus, select:focus, textarea:focus, [tabindex]:focus {
      outline: 3px solid #1A6BFF !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 0 4px rgba(26, 107, 255, 0.3) !important;
    }
  `);
}

function applyLargerTargets() {
  injectStyle('focusassit-larger-targets', `
    button, a, input[type="button"], input[type="submit"],
    input[type="checkbox"], input[type="radio"] {
      min-height: 44px !important; min-width: 44px !important; padding: 12px !important;
    }
  `);
}

function applyStickyControls() {
  if (document.getElementById('focusassit-sticky-toolbar')) return;
  const toolbar = document.createElement('div');
  toolbar.id = 'focusassit-sticky-toolbar';
  toolbar.style.cssText = `
    position: fixed; bottom: 20px; right: 20px;
    background-color: #1A6BFF; color: white;
    padding: 10px 16px; border-radius: 12px;
    z-index: 2147483647; font-size: 12px; font-weight: 600;
    box-shadow: 0 4px 16px rgba(0,0,0,0.18); cursor: pointer;
    font-family: Inter, system-ui, sans-serif;
  `;
  toolbar.textContent = 'FocusAssit ♿';
  document.body.appendChild(toolbar);
}

function onMouseMoveHighlight(e) {
  if (!currentSettings?.cognitive?.focusHighlight) return;
  const paragraph = e.target.closest('p');
  if (paragraph && paragraph !== currentlyHighlightedElement) {
    currentlyHighlightedElement?.classList.remove('focusassit-focus-highlight');
    paragraph.classList.add('focusassit-focus-highlight');
    currentlyHighlightedElement = paragraph;
  }
}

function setupFocusHighlight() {
  if (document.getElementById('focusassit-focus-highlight-style')) return;
  injectStyle('focusassit-focus-highlight-style', `
    .focusassit-focus-highlight {
      border-left: 4px solid #1A6BFF !important;
      background-color: rgba(26, 107, 255, 0.07) !important;
      padding-left: 12px !important;
      transition: all 0.2s ease !important;
    }
  `);
  document.addEventListener('mousemove', onMouseMoveHighlight);
}

function onClickTTS(e) {
  if (!currentSettings?.auditory?.textToSpeech) return;

  // 1. If the user has text selected, read that
  const selection = window.getSelection();
  if (selection && selection.toString().trim().length > 0) {
    speakText(selection.toString().trim());
    return;
  }

  // 2. Walk up from the clicked element to find the nearest node with meaningful text
  const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'LI', 'TD', 'TH', 'BLOCKQUOTE', 'FIGCAPTION', 'LABEL', 'CAPTION',
    'DT', 'DD', 'SUMMARY', 'ARTICLE', 'SECTION']);

  let el = e.target;
  while (el && el !== document.body) {
    if (BLOCK_TAGS.has(el.tagName)) {
      speakText(el.innerText.trim());
      return;
    }
    el = el.parentElement;
  }

  // 3. Fallback: read whatever element was clicked if it has text
  const text = e.target.innerText?.trim();
  if (text && text.length > 1) speakText(text);
}

function setupTextToSpeech() {
  if (document.getElementById('focusassit-tts-sentinel')) return;
  const sentinel = document.createElement('meta');
  sentinel.id = 'focusassit-tts-sentinel';
  document.head.appendChild(sentinel);
  document.addEventListener('click', onClickTTS);
}

function speakText(text) {
  if (!text || !text.trim()) return;
  chrome.runtime.sendMessage({
    action: 'ttsSpeak',
    text: text.trim().substring(0, 3000),
    rate: currentSettings?.auditory?.ttsSpeed ?? 1.0
  });
}

function applyCaptionSupport() {
  document.querySelectorAll('video').forEach(video => {
    const tracks = video.querySelectorAll('track[kind="captions"], track[kind="subtitles"]');
    if (tracks.length === 0) return;
    if (!video.dataset.awId) video.dataset.awId = Math.random().toString(36).slice(2, 9);
    const containerId = `focusassit-captions-${video.dataset.awId}`;
    if (document.getElementById(containerId)) return;

    const captionContainer = document.createElement('div');
    captionContainer.id = containerId;
    captionContainer.style.cssText = `
      position: fixed; bottom: 60px; left: 50%; transform: translateX(-50%);
      background-color: rgba(0,0,0,0.8); color: white;
      padding: 10px 18px; border-radius: 8px; max-width: 80%;
      text-align: center; font-size: 14px; z-index: 2147483646; display: none;
    `;
    document.body.appendChild(captionContainer);
    video.addEventListener('play',  () => { captionContainer.style.display = 'block'; captionContainer.textContent = 'Captions enabled'; });
    video.addEventListener('pause', () => { captionContainer.style.display = 'none'; });
  });
}

// ─── Remove Everything ────────────────────────────────────────────────────────

function removeAllFocusAssitStyles() {
  [
    'focusassit-high-contrast', 'focusassit-dyslexia-font', 'focusassit-font-size',
    'focusassit-color-filter', 'focusassit-bg-tint', 'focusassit-font-family',
    'focusassit-distraction-free', 'focusassit-popup-blocker',
    'focusassit-keyboard-nav', 'focusassit-larger-targets',
    'focusassit-focus-highlight-style', 'focusassit-tts-sentinel'
  ].forEach(removeStyle);

  document.getElementById('focusassit-sticky-toolbar')?.remove();
  document.getElementById('focusassit-svg-filters')?.remove();
  document.removeEventListener('mousemove', onMouseMoveHighlight);
  document.removeEventListener('click', onClickTTS);
  chrome.runtime.sendMessage({ action: 'ttsStop' }).catch(() => {});
  currentlyHighlightedElement?.classList.remove('focusassit-focus-highlight');
  currentlyHighlightedElement = null;
}

// ─── Apply Settings ───────────────────────────────────────────────────────────

function applySettings() {
  if (isApplying || !currentSettings) return;
  isApplying = true;

  requestAnimationFrame(() => {
    try {
      if (!currentSettings.enabled) {
        removeAllFocusAssitStyles();
        return;
      }

      const v = currentSettings.visual    || {};
      const c = currentSettings.cognitive || {};
      const m = currentSettings.motor     || {};
      const a = currentSettings.auditory  || {};

      // Visual
      v.highContrast ? applyHighContrast()  : removeStyle('focusassit-high-contrast');
      v.dyslexiaFont  ? applyDyslexiaFont()   : removeStyle('focusassit-dyslexia-font');
      applyFontSize(v.fontSize || 16);
      (v.colorFilter && v.colorFilter !== 'none')
        ? applyColorFilter(v.colorFilter)
        : (removeStyle('focusassit-color-filter'), document.getElementById('focusassit-svg-filters')?.remove());
      applyBackgroundTint(v.backgroundTint || 'white');
      (v.fontFamily && v.fontFamily !== 'system')
        ? applyFontFamily(v.fontFamily)
        : removeStyle('focusassit-font-family');

      // Cognitive
      c.distractionFree ? applyDistractionFree() : removeStyle('focusassit-distraction-free');
      c.popupBlocker    ? applyPopupBlocker()     : removeStyle('focusassit-popup-blocker');
      if (c.focusHighlight) {
        setupFocusHighlight();
      } else {
        removeStyle('focusassit-focus-highlight-style');
        document.removeEventListener('mousemove', onMouseMoveHighlight);
        currentlyHighlightedElement?.classList.remove('focusassit-focus-highlight');
        currentlyHighlightedElement = null;
      }

      // Motor
      m.keyboardNav   ? applyKeyboardNav()   : removeStyle('focusassit-keyboard-nav');
      m.largerTargets ? applyLargerTargets() : removeStyle('focusassit-larger-targets');
      if (m.stickyControls) applyStickyControls();
      else document.getElementById('focusassit-sticky-toolbar')?.remove();

      // Auditory
      if (a.textToSpeech) setupTextToSpeech();
      else {
        removeStyle('focusassit-tts-sentinel');
        document.removeEventListener('click', onClickTTS);
        chrome.runtime.sendMessage({ action: 'ttsStop' }).catch(() => {});
      }
      if (a.captionSupport) applyCaptionSupport();

    } finally {
      isApplying = false;
    }
  });
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

function showStatusBadge() {
  document.getElementById('focusassit-status-badge')?.remove();
  const badge = document.createElement('div');
  badge.id = 'focusassit-status-badge';
  badge.textContent = 'FocusAssit ON';
  badge.style.cssText = `
    position: fixed; top: 20px; right: 20px;
    background-color: #34C759; color: white;
    padding: 8px 16px; border-radius: 999px;
    font-size: 12px; font-weight: 600;
    z-index: 2147483647;
    box-shadow: 0 2px 12px rgba(0,0,0,0.15);
    font-family: Inter, system-ui, sans-serif;
    opacity: 1; transition: opacity 1.5s ease 0.5s;
  `;
  document.body.appendChild(badge);
  requestAnimationFrame(() => requestAnimationFrame(() => { badge.style.opacity = '0'; }));
  setTimeout(() => badge.remove(), 2200);
}

// ─── Initialization ───────────────────────────────────────────────────────────

const DEFAULT_SETTINGS = {
  enabled: true,
  visual:    { highContrast: false, dyslexiaFont: false, fontSize: 16, colorFilter: 'none', fontFamily: 'system', backgroundTint: 'white' },
  cognitive: { distractionFree: false, focusHighlight: false, popupBlocker: false },
  motor:     { keyboardNav: false, largerTargets: false, stickyControls: false },
  auditory:  { textToSpeech: false, ttsSpeed: 1, visualAlerts: false, captionSupport: false }
};

async function initialize() {
  const domain = new URL(window.location.href).hostname;
  const result = await chrome.storage.sync.get(null);

  currentSettings = deepMerge({}, DEFAULT_SETTINGS);
  if (result.global)              currentSettings = deepMerge(currentSettings, result.global);
  if (result[`site:${domain}`])   currentSettings = deepMerge(currentSettings, result[`site:${domain}`]);

  if (currentSettings.enabled) {
    applySettings();
    showStatusBadge();
  }
}

// ─── Message Listener ─────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'ping') {
    sendResponse({ status: 'ok' });
  } else if (request.action === 'settingsUpdated') {
    currentSettings = request.settings;
    applySettings();
    sendResponse({ status: 'ok' });
  } else if (request.action === 'getPageContent') {
    sendResponse({ content: document.body.innerText || '' });
  } else if (request.action === 'ttsEvent') {
    if (currentSettings?.auditory?.visualAlerts) {
      document.body.style.outline = request.type === 'start' ? '4px solid #FFD60A' : '';
    }
  }
  return false;
});

// ─── Boot ─────────────────────────────────────────────────────────────────────

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}

// SPA navigation: only re-apply on URL changes, debounced 200ms
let observerTimer = null;
const observer = new MutationObserver(() => {
  const url = window.location.href;
  if (url !== lastUrl) {
    lastUrl = url;
    clearTimeout(observerTimer);
    observerTimer = setTimeout(() => {
      if (currentSettings?.enabled) applySettings();
    }, 200);
  }
});

observer.observe(document.documentElement, { childList: true, subtree: false });
