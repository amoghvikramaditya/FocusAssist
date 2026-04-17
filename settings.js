// Settings page functionality
let currentDomain = '';
let currentSettings = null;
let savedProfiles = [];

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

const DEFAULT_SETTINGS = {
  enabled: true,
  visual: {
    highContrast: true,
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

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  // Get current domain — settings.html is a standalone tab, so handle gracefully
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && !tab.url.startsWith('chrome')) {
      currentDomain = new URL(tab.url).hostname;
    }
  } catch (_) { /* no navigable tab */ }

  // Load settings
  await loadSettings();

  // Setup event listeners
  setupEventListeners();

  // Update UI
  updateUI();

  // Load profiles
  await loadProfiles();
});

async function loadSettings() {
  const result = await chrome.storage.sync.get(null);

  currentSettings = deepMerge({}, DEFAULT_SETTINGS);
  if (result.global)                   currentSettings = deepMerge(currentSettings, result.global);
  if (result[`site:${currentDomain}`]) currentSettings = deepMerge(currentSettings, result[`site:${currentDomain}`]);

  // Load API key
  if (result.openaiApiKey) {
    document.getElementById('openaiApiKey').value = result.openaiApiKey;
  }
}

async function loadProfiles() {
  const result = await chrome.storage.sync.get('profiles');
  savedProfiles = result.profiles || [];
  renderProfiles();
}

function renderProfiles() {
  const profilesList = document.getElementById('profilesList');
  
  if (savedProfiles.length === 0) {
    profilesList.innerHTML = '<p class="help-text">No profiles saved yet</p>';
    return;
  }

  profilesList.innerHTML = '';
  savedProfiles.forEach((profile, index) => {
    const profileItem = document.createElement('div');
    profileItem.className = 'profile-item';
    profileItem.innerHTML = `
      <span class="profile-item-name">${profile.name}</span>
      <div class="profile-item-actions">
        <button class="btn-small" onclick="applyProfile(${index})">Apply</button>
        <button class="btn-small delete" onclick="deleteProfile(${index})">Delete</button>
      </div>
    `;
    profilesList.appendChild(profileItem);
  });
}

function setupEventListeners() {
  // Sidebar navigation
  document.querySelectorAll('.sidebar-item').forEach(item => {
    item.addEventListener('click', (e) => {
      document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
      document.querySelectorAll('.panel-content').forEach(p => p.classList.remove('active'));
      
      e.target.classList.add('active');
      const panelId = `${e.target.dataset.panel}-panel`;
      document.getElementById(panelId).classList.add('active');
    });
  });

  // Visual settings
  document.querySelectorAll('.option-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.target.parentElement.querySelectorAll('.option-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      
      if (e.target.dataset.option === 'high-contrast-on') {
        currentSettings.visual.highContrast = true;
      } else if (e.target.dataset.option === 'high-contrast-off') {
        currentSettings.visual.highContrast = false;
      }
      updateLivePreview();
    });
  });

  document.getElementById('fontFamily').addEventListener('change', (e) => {
    currentSettings.visual.fontFamily = e.target.value;
    updateLivePreview();
  });

  document.getElementById('fontSizeDecrement').addEventListener('click', () => {
    if (currentSettings.visual.fontSize > 12) {
      currentSettings.visual.fontSize--;
      updateFontSizeDisplay();
      updateLivePreview();
    }
  });

  document.getElementById('fontSizeIncrement').addEventListener('click', () => {
    if (currentSettings.visual.fontSize < 28) {
      currentSettings.visual.fontSize++;
      updateFontSizeDisplay();
      updateLivePreview();
    }
  });

  document.getElementById('fontSizeInput').addEventListener('change', (e) => {
    let size = parseInt(e.target.value);
    if (size < 12) size = 12;
    if (size > 28) size = 28;
    currentSettings.visual.fontSize = size;
    updateFontSizeDisplay();
    updateLivePreview();
  });

  document.getElementById('colorFilterSettings').addEventListener('change', (e) => {
    currentSettings.visual.colorFilter = e.target.value;
  });

  document.querySelectorAll('.swatch').forEach(swatch => {
    swatch.addEventListener('click', (e) => {
      document.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
      e.target.classList.add('active');
      currentSettings.visual.backgroundTint = e.target.dataset.color;
    });
  });

  // Cognitive settings
  document.getElementById('distractionFreeSettings').addEventListener('change', (e) => {
    currentSettings.cognitive.distractionFree = e.target.checked;
  });

  document.getElementById('focusHighlightSettings').addEventListener('change', (e) => {
    currentSettings.cognitive.focusHighlight = e.target.checked;
  });

  document.getElementById('popupBlockerSettings').addEventListener('change', (e) => {
    currentSettings.cognitive.popupBlocker = e.target.checked;
  });

  // Motor settings
  document.getElementById('keyboardNavSettings').addEventListener('change', (e) => {
    currentSettings.motor.keyboardNav = e.target.checked;
  });

  document.getElementById('largerTargetsSettings').addEventListener('change', (e) => {
    currentSettings.motor.largerTargets = e.target.checked;
  });

  document.getElementById('stickyControlsSettings').addEventListener('change', (e) => {
    currentSettings.motor.stickyControls = e.target.checked;
  });

  // Auditory settings
  document.getElementById('textToSpeechSettings').addEventListener('change', (e) => {
    currentSettings.auditory.textToSpeech = e.target.checked;
  });

  document.getElementById('ttsSpeedSettings').addEventListener('input', (e) => {
    currentSettings.auditory.ttsSpeed = parseFloat(e.target.value);
    document.getElementById('ttsSpeedDisplay').textContent = `${currentSettings.auditory.ttsSpeed.toFixed(1)}x`;
  });

  document.getElementById('visualAlertsSettings').addEventListener('change', (e) => {
    currentSettings.auditory.visualAlerts = e.target.checked;
  });

  document.getElementById('captionSupportSettings').addEventListener('change', (e) => {
    currentSettings.auditory.captionSupport = e.target.checked;
  });

  // Profiles
  document.getElementById('saveProfileBtn').addEventListener('click', saveProfile);
  document.getElementById('applyGlobally').addEventListener('change', (e) => {
    const text = e.target.checked ? 'Apply globally across all websites' : `Apply only to ${currentDomain}`;
    document.getElementById('applyGloballyText').textContent = text;
  });

  // Footer buttons
  document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
  document.getElementById('resetSettingsBtn').addEventListener('click', resetSettings);

  // API key
  document.getElementById('openaiApiKey').addEventListener('change', async (e) => {
    await chrome.storage.sync.set({ openaiApiKey: e.target.value.trim() });
  });
}

function updateUI() {
  // Visual settings
  document.querySelectorAll('.option-btn').forEach(btn => {
    btn.classList.remove('active');
    if (currentSettings.visual.highContrast && btn.dataset.option === 'high-contrast-on') {
      btn.classList.add('active');
    } else if (!currentSettings.visual.highContrast && btn.dataset.option === 'high-contrast-off') {
      btn.classList.add('active');
    }
  });

  document.getElementById('fontFamily').value = currentSettings.visual.fontFamily || 'system';
  updateFontSizeDisplay();
  document.getElementById('colorFilterSettings').value = currentSettings.visual.colorFilter || 'none';

  // Set active swatch
  document.querySelectorAll('.swatch').forEach(swatch => {
    swatch.classList.remove('active');
    if (swatch.dataset.color === (currentSettings.visual.backgroundTint || 'white')) {
      swatch.classList.add('active');
    }
  });

  // Cognitive settings
  document.getElementById('distractionFreeSettings').checked = currentSettings.cognitive.distractionFree;
  document.getElementById('focusHighlightSettings').checked = currentSettings.cognitive.focusHighlight;
  document.getElementById('popupBlockerSettings').checked = currentSettings.cognitive.popupBlocker;

  // Motor settings
  document.getElementById('keyboardNavSettings').checked = currentSettings.motor.keyboardNav;
  document.getElementById('largerTargetsSettings').checked = currentSettings.motor.largerTargets;
  document.getElementById('stickyControlsSettings').checked = currentSettings.motor.stickyControls;

  // Auditory settings
  document.getElementById('textToSpeechSettings').checked = currentSettings.auditory.textToSpeech;
  document.getElementById('ttsSpeedSettings').value = currentSettings.auditory.ttsSpeed;
  document.getElementById('ttsSpeedDisplay').textContent = `${currentSettings.auditory.ttsSpeed.toFixed(1)}x`;
  document.getElementById('visualAlertsSettings').checked = currentSettings.auditory.visualAlerts;
  document.getElementById('captionSupportSettings').checked = currentSettings.auditory.captionSupport;

  updateLivePreview();
}

function updateFontSizeDisplay() {
  document.getElementById('fontSizeDisplay').textContent = `${currentSettings.visual.fontSize}px`;
  document.getElementById('fontSizeInput').value = currentSettings.visual.fontSize;
}

function updateLivePreview() {
  const preview = document.getElementById('livePreview');
  
  let fontFamily = 'Inter, system-ui, sans-serif';
  if (currentSettings.visual.fontFamily === 'opendyslexic') {
    fontFamily = "'OpenDyslexic', sans-serif";
  } else if (currentSettings.visual.fontFamily === 'inter') {
    fontFamily = "'Inter', sans-serif";
  } else if (currentSettings.visual.fontFamily === 'atkinson') {
    fontFamily = "'Atkinson Hyperlegible', sans-serif";
  }

  preview.style.fontFamily = fontFamily;
  preview.style.fontSize = `${currentSettings.visual.fontSize}px`;
  preview.style.fontWeight = currentSettings.visual.highContrast ? '700' : '400';
}

async function saveSettings() {
  const applyGlobally = document.getElementById('applyGlobally').checked;
  
  if (applyGlobally) {
    await chrome.storage.sync.set({ global: currentSettings });
  } else {
    const domainKey = `site:${currentDomain}`;
    await chrome.storage.sync.set({ [domainKey]: currentSettings });
  }

  // Show success message
  const btn = document.getElementById('saveSettingsBtn');
  const originalText = btn.textContent;
  btn.textContent = 'Saved!';
  setTimeout(() => {
    btn.textContent = originalText;
  }, 2000);

  // Notify content script
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, {
    action: 'settingsUpdated',
    settings: currentSettings
  }).catch(() => {
    // Content script might not be ready
  });
}

async function resetSettings() {
  if (confirm('Reset all settings to defaults?')) {
    const domainKey = `site:${currentDomain}`;
    await chrome.storage.sync.remove(domainKey);
    currentSettings = { ...DEFAULT_SETTINGS };
    updateUI();
  }
}

async function saveProfile() {
  const profileName = document.getElementById('profileName').value.trim();
  
  if (!profileName) {
    alert('Please enter a profile name');
    return;
  }

  const profile = {
    name: profileName,
    settings: { ...currentSettings }
  };

  savedProfiles.push(profile);
  await chrome.storage.sync.set({ profiles: savedProfiles });

  document.getElementById('profileName').value = '';
  renderProfiles();
}

async function applyProfile(index) {
  if (index >= 0 && index < savedProfiles.length) {
    currentSettings = { ...savedProfiles[index].settings };
    updateUI();
  }
}

async function deleteProfile(index) {
  if (confirm('Delete this profile?')) {
    savedProfiles.splice(index, 1);
    await chrome.storage.sync.set({ profiles: savedProfiles });
    renderProfiles();
  }
}
