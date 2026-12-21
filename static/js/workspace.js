// Workspace page: the right ribbon switches the middle portion between Data, Validate and Ask Bot.
(function () {
  'use strict';

  var root = document.getElementById('workspace');
  if (!root) { return; }

  var dataset = root.dataset.dataset;
  var panels = {};
  root.querySelectorAll('.ws-panel').forEach(function (panel) { panels[panel.dataset.view] = panel; });
  var buttons = document.querySelectorAll('.ribbon-btn');
  var datasetLinks = document.querySelectorAll('.left_tblsidebar a[data-base]');
  var hasDataTables = window.jQuery && window.jQuery.fn && window.jQuery.fn.dataTable;

  function initDataTable() {
    var table = document.getElementById('dtable_' + dataset);
    if (table && hasDataTables) {
      window.jQuery(table).DataTable({ scrollX: true, pageLength: 25 });
    }
  }

  // Panels are hidden with display:none, so charts and tables need a nudge to measure themselves once visible.
  function refreshView(view) {
    if (view === 'data' && hasDataTables) {
      window.jQuery.fn.dataTable.tables({ visible: true, api: true }).columns.adjust();
    } else if (view === 'validate') {
      window.dispatchEvent(new Event('resize'));
    } else if (view === 'chat') {
      var input = document.getElementById('textInput');
      var chat = document.querySelector('.chat-container');
      if (chat) { chat.scrollTop = chat.scrollHeight; }
      if (input) { input.focus(); }
    }
  }

  function setView(view) {
    if (!panels[view]) { return; }
    Object.keys(panels).forEach(function (name) { panels[name].hidden = name !== view; });
    buttons.forEach(function (button) {
      var active = button.dataset.view === view;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    // Keep the chosen view when moving to another dataset from the left ribbon
    datasetLinks.forEach(function (link) { link.href = link.dataset.base + '?view=' + view; });
    root.dataset.view = view;
    window.history.replaceState(null, '', '?view=' + view);
    refreshView(view);
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      if (!button.disabled) { setView(button.dataset.view); }
    });
  });

  // Other scripts (e.g. the pinboard toast) can ask the workspace to switch view and scroll to a section
  document.addEventListener('workspace:setview', function (event) {
    var detail = event.detail || {};
    setView(detail.view);
    var target = detail.scrollTo && document.getElementById(detail.scrollTo);
    if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });

  var downloadButton = document.getElementById('downloadBtn');
  if (downloadButton) {
    downloadButton.addEventListener('click', function () { console.log('Downloading table data...'); });
  }

  initDataTable();
  refreshView(root.dataset.view);
})();
