// Helpers used by the chat widget to display user and bot messages safely.
(function (global) {
  'use strict';

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Wrap tables so wide results scroll inside the bubble instead of stretching the chat.
  function wrapTables(html) {
    return html
      .replace(/<table/g, '<div class="chat-table-wrap"><table')
      .replace(/<\/table>/g, '</table></div>');
  }

  // Convert the bot's Markdown reply into sanitised HTML.
  // Falls back to escaped, line-preserving text when marked/DOMPurify are unavailable.
  function renderChatText(text) {
    var source = text == null ? '' : String(text);
    if (global.marked && global.DOMPurify) {
      var html = global.marked.parse(source, { gfm: true, breaks: true });
      return '<div class="chat-md">' + wrapTables(global.DOMPurify.sanitize(html)) + '</div>';
    }
    return '<div class="chat-md chat-plain">' + escapeHtml(source) + '</div>';
  }

  // Sanitise stored HTML again before it is re-rendered (e.g. pinned answers read back from localStorage).
  function sanitizeHtml(html) {
    var source = html == null ? '' : String(html);
    return global.DOMPurify ? global.DOMPurify.sanitize(source) : escapeHtml(source);
  }

  global.ChatFormat = { escapeHtml: escapeHtml, renderChatText: renderChatText, sanitizeHtml: sanitizeHtml };
})(window);
