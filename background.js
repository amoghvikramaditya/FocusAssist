// Background service worker for FocusAssit

// Listen for extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    // Open settings page on first install
    chrome.runtime.openOptionsPage();
  }
});

// Listen for messages from content scripts or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getSettings') {
    chrome.storage.sync.get(null, (result) => {
      sendResponse({ settings: result });
    });
    return true;
  }

  if (request.action === 'ttsSpeak') {
    chrome.tts.stop();
    chrome.tts.speak(request.text, {
      rate:  request.rate  ?? 1.0,
      pitch: 1.0,
      volume: 1.0,
      onEvent: (event) => {
        // Relay start/end back to the content script for visual alerts
        if (sender.tab?.id && (event.type === 'start' || event.type === 'end')) {
          chrome.tabs.sendMessage(sender.tab.id, {
            action: 'ttsEvent',
            type: event.type
          }).catch(() => {});
        }
      }
    });
    sendResponse({ ok: true });
  }

  if (request.action === 'ttsStop') {
    chrome.tts.stop();
    sendResponse({ ok: true });
  }
});

// Monitor tab changes
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  const tab = await chrome.tabs.get(activeInfo.tabId);
  
  // Inject content script if needed
  try {
    await chrome.tabs.sendMessage(activeInfo.tabId, { action: 'ping' });
  } catch (error) {
    // Content script not loaded, inject it
    chrome.scripting.executeScript({
      target: { tabId: activeInfo.tabId },
      files: ['content.js']
    }).catch(() => {
      // Script injection might fail for certain pages (chrome://, etc.)
    });
  }
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
  // Open popup (default behavior)
});
