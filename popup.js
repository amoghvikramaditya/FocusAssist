// Deep merge utility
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

// Default settings
const DEFAULT_SETTINGS = {
  enabled: true,
  visual: {
    highContrast: false,
    dyslexiaFont: false,
    fontSize: 16,
    colorFilter: 'none',
    fontFamily: 'system',
    backgroundTint: 'white'
  },
  cognitive: {
    distractionFree: false,
    focusHighlight: false,
    popupBlocker: false
  },
  motor: {
    keyboardNav: false,
    largerTargets: false,
    stickyControls: false
  },
  auditory: {
    textToSpeech: false,
    ttsSpeed: 1,
    visualAlerts: false,
    captionSupport: false
  }
};

let currentDomain = '';
let currentSettings = deepMerge({}, DEFAULT_SETTINGS);
// Track which quick profile (if any) is currently active
let activeProfile = null; // 'dyslexia' | 'focus' | 'lowVision' | null

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  // Set up listeners immediately so tabs are clickable before storage loads
  setupEventListeners();

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && !tab.url.startsWith('chrome')) {
      currentDomain = new URL(tab.url).hostname;
    }
  } catch (_) { /* non-navigable tab */ }

  await loadSettings();
  updateUI();
});

async function loadSettings() {
  const result = await chrome.storage.sync.get(null);

  currentSettings = deepMerge({}, DEFAULT_SETTINGS);
  if (result.global)              currentSettings = deepMerge(currentSettings, result.global);
  if (result[`site:${currentDomain}`]) currentSettings = deepMerge(currentSettings, result[`site:${currentDomain}`]);
}

async function saveSettings() {
  const domainKey = `site:${currentDomain}`;
  await chrome.storage.sync.set({ [domainKey]: currentSettings });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    chrome.tabs.sendMessage(tab.id, {
      action: 'settingsUpdated',
      settings: currentSettings
    }).catch(() => { /* content script not ready */ });
  }
}

function setupEventListeners() {
  // Master toggle
  document.getElementById('masterToggle').addEventListener('change', async (e) => {
    currentSettings.enabled = e.target.checked;
    document.querySelector('.status-label').textContent = e.target.checked ? 'ON' : 'OFF';
    await saveSettings();
  });

  // Tab switching
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const tab = e.currentTarget; // always the button, not a child span
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`${tab.dataset.tab}-tab`).classList.add('active');
    });
  });

  // Visual controls
  document.getElementById('highContrast').addEventListener('change', async (e) => {
    currentSettings.visual.highContrast = e.target.checked;
    activeProfile = null;
    updateProfileButtons();
    await saveSettings();
  });

  document.getElementById('dyslexiaFont').addEventListener('change', async (e) => {
    currentSettings.visual.dyslexiaFont = e.target.checked;
    activeProfile = null;
    updateProfileButtons();
    await saveSettings();
  });

  document.getElementById('fontSize').addEventListener('input', async (e) => {
    currentSettings.visual.fontSize = parseInt(e.target.value);
    document.getElementById('fontSizeValue').textContent = `${currentSettings.visual.fontSize}px`;
    await saveSettings();
  });

  document.getElementById('colorFilter').addEventListener('change', async (e) => {
    currentSettings.visual.colorFilter = e.target.value;
    await saveSettings();
  });

  // Cognitive controls
  document.getElementById('distractionFree').addEventListener('change', async (e) => {
    currentSettings.cognitive.distractionFree = e.target.checked;
    activeProfile = null;
    updateProfileButtons();
    await saveSettings();
  });

  document.getElementById('focusHighlight').addEventListener('change', async (e) => {
    currentSettings.cognitive.focusHighlight = e.target.checked;
    activeProfile = null;
    updateProfileButtons();
    await saveSettings();
  });

  document.getElementById('popupBlocker').addEventListener('change', async (e) => {
    currentSettings.cognitive.popupBlocker = e.target.checked;
    await saveSettings();
  });

  // AI Summary button
  document.getElementById('summariseBtn').addEventListener('click', async () => {
    await generateSummary();
  });

  // Motor controls
  document.getElementById('keyboardNav').addEventListener('change', async (e) => {
    currentSettings.motor.keyboardNav = e.target.checked;
    await saveSettings();
  });

  document.getElementById('largerTargets').addEventListener('change', async (e) => {
    currentSettings.motor.largerTargets = e.target.checked;
    await saveSettings();
  });

  document.getElementById('stickyControls').addEventListener('change', async (e) => {
    currentSettings.motor.stickyControls = e.target.checked;
    await saveSettings();
  });

  // Auditory controls
  document.getElementById('textToSpeech').addEventListener('change', async (e) => {
    currentSettings.auditory.textToSpeech = e.target.checked;
    await saveSettings();
  });

  document.getElementById('ttsSpeed').addEventListener('input', async (e) => {
    currentSettings.auditory.ttsSpeed = parseFloat(e.target.value);
    document.getElementById('ttsSpeedValue').textContent = `${currentSettings.auditory.ttsSpeed.toFixed(1)}x`;
    await saveSettings();
  });

  document.getElementById('visualAlerts').addEventListener('change', async (e) => {
    currentSettings.auditory.visualAlerts = e.target.checked;
    await saveSettings();
  });

  document.getElementById('captionSupport').addEventListener('change', async (e) => {
    currentSettings.auditory.captionSupport = e.target.checked;
    await saveSettings();
  });

  // Quick profiles — toggleable: click active profile to turn it off
  document.getElementById('dyslexiaBtn').addEventListener('click', async () => {
    if (activeProfile === 'dyslexia') {
      // Toggle off
      currentSettings.visual.dyslexiaFont = false;
      currentSettings.visual.fontSize = DEFAULT_SETTINGS.visual.fontSize;
      activeProfile = null;
    } else {
      currentSettings.visual.dyslexiaFont = true;
      currentSettings.visual.fontSize = 18;
      activeProfile = 'dyslexia';
    }
    await saveSettings();
    updateUI();
  });

  document.getElementById('focusBtn').addEventListener('click', async () => {
    if (activeProfile === 'focus') {
      currentSettings.cognitive.distractionFree = false;
      currentSettings.cognitive.focusHighlight = false;
      activeProfile = null;
    } else {
      currentSettings.cognitive.distractionFree = true;
      currentSettings.cognitive.focusHighlight = true;
      activeProfile = 'focus';
    }
    await saveSettings();
    updateUI();
  });

  document.getElementById('lowVisionBtn').addEventListener('click', async () => {
    if (activeProfile === 'lowVision') {
      currentSettings.visual.highContrast = false;
      currentSettings.visual.fontSize = DEFAULT_SETTINGS.visual.fontSize;
      currentSettings.visual.colorFilter = 'none';
      activeProfile = null;
    } else {
      currentSettings.visual.highContrast = true;
      currentSettings.visual.fontSize = 20;
      currentSettings.visual.colorFilter = 'grayscale';
      activeProfile = 'lowVision';
    }
    await saveSettings();
    updateUI();
  });

  // Settings link
  document.getElementById('settingsLink').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  // Reset button
  document.getElementById('resetBtn').addEventListener('click', async () => {
    if (confirm('Reset all settings for this domain?')) {
      const domainKey = `site:${currentDomain}`;
      await chrome.storage.sync.remove(domainKey);
      currentSettings = deepMerge({}, DEFAULT_SETTINGS);
      activeProfile = null;
      await saveSettings();
      updateUI();
    }
  });
}

function updateProfileButtons() {
  document.getElementById('dyslexiaBtn').classList.toggle('active', activeProfile === 'dyslexia');
  document.getElementById('focusBtn').classList.toggle('active', activeProfile === 'focus');
  document.getElementById('lowVisionBtn').classList.toggle('active', activeProfile === 'lowVision');
}

function updateUI() {
  // Master toggle + label
  document.getElementById('masterToggle').checked = currentSettings.enabled;
  document.querySelector('.status-label').textContent = currentSettings.enabled ? 'ON' : 'OFF';

  // Profile buttons
  updateProfileButtons();

  // Visual controls
  document.getElementById('highContrast').checked = currentSettings.visual.highContrast;
  document.getElementById('dyslexiaFont').checked = currentSettings.visual.dyslexiaFont;
  document.getElementById('fontSize').value = currentSettings.visual.fontSize;
  document.getElementById('fontSizeValue').textContent = `${currentSettings.visual.fontSize}px`;
  document.getElementById('colorFilter').value = currentSettings.visual.colorFilter;

  // Cognitive controls
  document.getElementById('distractionFree').checked = currentSettings.cognitive.distractionFree;
  document.getElementById('focusHighlight').checked = currentSettings.cognitive.focusHighlight;
  document.getElementById('popupBlocker').checked = currentSettings.cognitive.popupBlocker;

  // Motor controls
  document.getElementById('keyboardNav').checked = currentSettings.motor.keyboardNav;
  document.getElementById('largerTargets').checked = currentSettings.motor.largerTargets;
  document.getElementById('stickyControls').checked = currentSettings.motor.stickyControls;

  // Auditory controls
  document.getElementById('textToSpeech').checked = currentSettings.auditory.textToSpeech;
  document.getElementById('ttsSpeed').value = currentSettings.auditory.ttsSpeed;
  document.getElementById('ttsSpeedValue').textContent = `${currentSettings.auditory.ttsSpeed.toFixed(1)}x`;
  document.getElementById('visualAlerts').checked = currentSettings.auditory.visualAlerts;
  document.getElementById('captionSupport').checked = currentSettings.auditory.captionSupport;
}

async function generateSummary() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  const summaryContainer = document.getElementById('summaryContainer');
  const summarySpinner = document.getElementById('summarySpinner');
  const summaryText = document.getElementById('summaryText');

  summaryContainer.style.display = 'block';
  summarySpinner.style.display = 'flex';
  summaryText.innerHTML = '';

  try {
    const result = await chrome.tabs.sendMessage(tab.id, { action: 'getPageContent' });
    const pageContent = result.content.substring(0, 3000);

    const storage = await chrome.storage.sync.get('openaiApiKey');
    if (!storage.openaiApiKey) {
      summarySpinner.style.display = 'none';
      summaryText.innerHTML = '<p style="color:#FF3B30;">Enter your OpenAI API key in Settings to use AI Summary</p>';
      return;
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${storage.openaiApiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 300,
        messages: [
          {
            role: 'system',
            content: 'You are a helpful assistant that summarises web pages in plain language.'
          },
          {
            role: 'user',
            content: `Provide a concise 4-5 sentence plain-language summary of this web page content:\n\n${pageContent}`
          }
        ]
      })
    });

    if (!response.ok) throw new Error(`API error: ${response.status}`);

    const data = await response.json();
    const summary = data.choices[0].message.content;

    summarySpinner.style.display = 'none';
    summaryText.innerHTML = `<p>${summary}</p>`;
  } catch (error) {
    summarySpinner.style.display = 'none';
    summaryText.innerHTML = `<p style="color:#FF3B30;">Error generating summary: ${error.message}</p>`;
  }
}
