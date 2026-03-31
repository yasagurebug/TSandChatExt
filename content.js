'use strict';

if (!window.__youtubeFocusSwitcherInitialized) {
  window.__youtubeFocusSwitcherInitialized = true;

  const HOTKEYS = {
    chat: {
      altKey: true,
      ctrlKey: false,
      metaKey: false,
      shiftKey: true,
      code: 'KeyW',
    },
    clock: {
      altKey: true,
      ctrlKey: false,
      metaKey: false,
      shiftKey: true,
      code: 'KeyQ',
    },
  };

  const SELECTORS = {
    chat: 'yt-live-chat-text-input-field-renderer#input > div#input[contenteditable]',
  };

  const CLOCK_SELECTORS = [
    '#extension-ytlc-timeline-note #ytlctn-ql-editor > div.ql-editor[contenteditable="true"]',
    '#extension-ytlc-timeline-note div.ql-editor[contenteditable="true"]',
    'div.ql-editor[contenteditable="true"]',
  ];

  const state = {
    composing: false,
    editors: {
      chat: { start: 0, end: 0, hasSelection: false },
      clock: { start: 0, end: 0, hasSelection: false },
    },
    lastFocused: null,
  };

  window.__youtubeFocusSwitcherLoaded = {
    loadedAt: new Date().toISOString(),
    hotkeys: HOTKEYS,
    selectors: SELECTORS,
    clockSelectors: CLOCK_SELECTORS,
  };

  document.documentElement.setAttribute('data-youtube-focus-switcher-loaded', '1');
  document.documentElement.setAttribute(
    'data-youtube-focus-switcher-loaded-at',
    window.__youtubeFocusSwitcherLoaded.loadedAt
  );

  // console.debug('[YouTube Focus Switcher] content script loaded', window.__youtubeFocusSwitcherLoaded);

  function getChatEditor() {
    const topWindow = window.top || window;

    try {
      return findUniqueElementAcrossDocuments(topWindow, [SELECTORS.chat]);
    } catch (error) {
      return null;
    }
  }

  function getClockEditor() {
    const topWindow = window.top || window;

    try {
      return findUniqueElementAcrossDocuments(topWindow, CLOCK_SELECTORS);
    } catch (error) {
      return null;
    }
  }

  function getEditor(name) {
    if (name === 'chat') {
      return getChatEditor();
    }

    if (name === 'clock') {
      return getClockEditor();
    }

    return null;
  }

  function isNodeWithinRoot(root, node) {
    return node === root || root.contains(node);
  }

  function collectReachableDocuments(rootWindow) {
    const visitedWindows = new Set();
    const documents = [];

    function visitWindow(candidateWindow) {
      if (!candidateWindow || visitedWindows.has(candidateWindow)) {
        return;
      }

      visitedWindows.add(candidateWindow);

      let candidateDocument;

      try {
        candidateDocument = candidateWindow.document;
      } catch (error) {
        return;
      }

      if (!candidateDocument) {
        return;
      }

      documents.push(candidateDocument);

      const frames = candidateDocument.querySelectorAll('iframe, frame');

      for (const frame of frames) {
        try {
          if (frame.contentWindow) {
            visitWindow(frame.contentWindow);
          }
        } catch (error) {
          continue;
        }
      }
    }

    visitWindow(rootWindow);

    return documents;
  }

  function findUniqueElementAcrossDocuments(rootWindow, selectors) {
    const documents = collectReachableDocuments(rootWindow);

    for (const selector of selectors) {
      const matches = [];

      for (const candidateDocument of documents) {
        matches.push(...candidateDocument.querySelectorAll(selector));
      }

      if (matches.length === 1) {
        return matches[0];
      }
    }

    return null;
  }

  function getSelectionForRoot(root) {
    const rootWindow = root.ownerDocument.defaultView;

    if (!rootWindow) {
      return null;
    }

    return rootWindow.getSelection();
  }

  function focusRoot(root) {
    const rootWindow = root.ownerDocument.defaultView;

    if (!rootWindow) {
      root.focus();
      return;
    }

    if (rootWindow.frameElement instanceof HTMLElement) {
      rootWindow.frameElement.focus();
    }

    rootWindow.focus();
    root.focus();
  }

  function matchesHotkey(event, hotkey) {
    return (
      event.code === hotkey.code &&
      event.altKey === hotkey.altKey &&
      event.ctrlKey === hotkey.ctrlKey &&
      event.metaKey === hotkey.metaKey &&
      event.shiftKey === hotkey.shiftKey
    );
  }

  function measureOffset(root, container, offset) {
    try {
      const range = root.ownerDocument.createRange();
      range.selectNodeContents(root);
      range.setEnd(container, offset);
      return range.toString().length;
    } catch (error) {
      return null;
    }
  }

  function getSelectionOffsets(root) {
    const selection = getSelectionForRoot(root);

    if (!selection || selection.rangeCount === 0) {
      return null;
    }

    const range = selection.getRangeAt(0);

    if (
      !isNodeWithinRoot(root, range.startContainer) ||
      !isNodeWithinRoot(root, range.endContainer)
    ) {
      return null;
    }

    const start = measureOffset(root, range.startContainer, range.startOffset);
    const end = measureOffset(root, range.endContainer, range.endOffset);

    if (start === null || end === null) {
      return null;
    }

    return {
      start,
      end,
    };
  }

  function findTextPoint(root, targetOffset) {
    const walker = root.ownerDocument.createTreeWalker(
      root,
      root.ownerDocument.defaultView.NodeFilter.SHOW_TEXT
    );
    let node = walker.nextNode();
    let remaining = targetOffset;
    let lastTextNode = null;

    while (node) {
      const textLength = node.textContent.length;
      lastTextNode = node;

      if (remaining <= textLength) {
        return { node, offset: remaining };
      }

      remaining -= textLength;
      node = walker.nextNode();
    }

    if (lastTextNode) {
      return {
        node: lastTextNode,
        offset: lastTextNode.textContent.length,
      };
    }

    return null;
  }

  function placeFallbackCaret(root, preferEnd) {
    const selection = getSelectionForRoot(root);

    if (!selection) {
      return false;
    }

    try {
      const range = root.ownerDocument.createRange();
      range.selectNodeContents(root);
      range.collapse(!preferEnd);
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    } catch (error) {
      return false;
    }
  }

  function setSelectionOffsets(root, start, end) {
    const selection = getSelectionForRoot(root);

    if (!selection) {
      return false;
    }

    const normalizedStart = Math.max(0, Math.min(start, end));
    const normalizedEnd = Math.max(normalizedStart, end);
    const startPoint = findTextPoint(root, normalizedStart);
    const endPoint = findTextPoint(root, normalizedEnd);

    focusRoot(root);

    try {
      const range = root.ownerDocument.createRange();

      if (startPoint && endPoint) {
        range.setStart(startPoint.node, startPoint.offset);
        range.setEnd(endPoint.node, endPoint.offset);
      } else {
        range.selectNodeContents(root);
        range.collapse(normalizedEnd === 0);
      }

      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    } catch (error) {
      return false;
    }
  }

  function saveEditorSelection(name, root) {
    if (!root) {
      return;
    }

    const offsets = getSelectionOffsets(root);

    if (!offsets) {
      return;
    }

    state.editors[name] = {
      start: offsets.start,
      end: offsets.end,
      hasSelection: true,
    };
  }

  function saveCurrentSelection() {
    saveEditorSelection('chat', getChatEditor());
    saveEditorSelection('clock', getClockEditor());
  }

  function focusEditor(name) {
    const root = getEditor(name);

    if (!root) {
      // console.log('[YouTube Focus Switcher] target editor not found:', {
      //   name,
      //   selector: name === 'clock' ? CLOCK_SELECTORS : SELECTORS[name] || null,
      //   framePath: window.location.pathname,
      // });
      return;
    }

    // console.log('[YouTube Focus Switcher] target editor found:', {
    //   name,
    //   tagName: root.tagName,
    //   id: root.id || null,
    //   className: root.className || null,
    //   isContentEditable: root.isContentEditable,
    // });

    const savedSelection = state.editors[name];

    if (savedSelection.hasSelection) {
      const restored = setSelectionOffsets(root, savedSelection.start, savedSelection.end);

      if (!restored) {
        root.focus();
        placeFallbackCaret(root, savedSelection.end > 0);
      }
    } else {
      focusRoot(root);
    }

    // console.log('[YouTube Focus Switcher] active element after focus:', {
    //   name,
    //   activeTagName: root.ownerDocument.activeElement ? root.ownerDocument.activeElement.tagName : null,
    //   activeId: root.ownerDocument.activeElement ? root.ownerDocument.activeElement.id : null,
    //   activeClassName: root.ownerDocument.activeElement ? root.ownerDocument.activeElement.className : null,
    //   matchesTarget: root.ownerDocument.activeElement === root,
    // });

    state.lastFocused = name;
  }

  function getHotkeyTarget(event) {
    if (matchesHotkey(event, HOTKEYS.chat)) {
      return 'chat';
    }

    if (matchesHotkey(event, HOTKEYS.clock)) {
      return 'clock';
    }

    return null;
  }

  function handleCompositionStart() {
    state.composing = true;
  }

  function handleCompositionEnd() {
    state.composing = false;
  }

  function handleKeydown(event) {
    const targetName = getHotkeyTarget(event);

    if (!targetName) {
      return;
    }

    const detectedAt = new Date().toISOString();
    document.documentElement.setAttribute('data-youtube-focus-switcher-hotkey', targetName);
    document.documentElement.setAttribute('data-youtube-focus-switcher-hotkey-at', detectedAt);

    // console.log('[YouTube Focus Switcher] hotkey detected:', {
    //   target: targetName,
    //   detectedAt,
    //   code: event.code,
    //   altKey: event.altKey,
    //   ctrlKey: event.ctrlKey,
    //   metaKey: event.metaKey,
    //   shiftKey: event.shiftKey,
    //   framePath: window.location.pathname,
    // });

    if (state.composing || event.isComposing || event.keyCode === 229) {
      // console.log('[YouTube Focus Switcher] hotkey ignored during composition');
      return;
    }

    event.preventDefault();
    saveCurrentSelection();
    focusEditor(targetName);
  }

  document.addEventListener('compositionstart', handleCompositionStart, true);
  document.addEventListener('compositionend', handleCompositionEnd, true);
  document.addEventListener('keydown', handleKeydown, true);
} else {
  // console.debug('[YouTube Focus Switcher] content script already initialized');
}
