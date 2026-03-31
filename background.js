'use strict';

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) {
    return;
  }

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const timestamp = new Date().toISOString();
      document.documentElement.setAttribute('data-youtube-focus-switcher-manual-ping', timestamp);
      console.debug('[YouTube Focus Switcher] manual action ping', timestamp);
    },
  });
});
