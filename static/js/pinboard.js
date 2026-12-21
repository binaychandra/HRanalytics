// Pinboard: lets chat answers (text or charts) be added to the Validate view as titled cards.
// Pins are stored per dataset in this browser's localStorage and rendered into #pinboard.
(function (global) {
  'use strict';

  var fmt = global.ChatFormat;
  var STORAGE_PREFIX = 'le_pins_';
  var TEXT_COLOR = '#1f3a44';
  var GRID_COLOR = 'rgba(17, 67, 86, 0.12)';

  var root = document.getElementById('pinboard');
  var grid = root ? root.querySelector('.pin-grid') : null;
  var charts = [];

  function storageKey(dataset) { return STORAGE_PREFIX + dataset; }

  function loadPins(dataset) {
    try {
      var value = JSON.parse(global.localStorage.getItem(storageKey(dataset)) || '[]');
      return Array.isArray(value) ? value : [];
    } catch (error) {
      return [];
    }
  }

  function savePins(dataset, pins) {
    try {
      global.localStorage.setItem(storageKey(dataset), JSON.stringify(pins));
      return true;
    } catch (error) {
      showToast('Could not save: browser storage is full or disabled.');
      return false;
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text !== undefined) { node.textContent = text; }
    return node;
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function defaultTitle(question) {
    var text = String(question || '').trim().replace(/[?.!\s]+$/, '');
    if (!text) { return 'Chat insight'; }
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return text.length > 80 ? text.slice(0, 77) + '...' : text;
  }

  // ---------- Rendering ----------
  function chartOptions(isRadial) {
    var options = {
      responsive: true,
      maintainAspectRatio: false,
      color: TEXT_COLOR,
      plugins: { legend: { display: true, position: 'bottom', labels: { color: TEXT_COLOR } } }
    };
    if (!isRadial) {
      options.scales = {
        x: { ticks: { color: TEXT_COLOR }, grid: { color: GRID_COLOR } },
        y: { beginAtZero: true, ticks: { color: TEXT_COLOR }, grid: { color: GRID_COLOR } }
      };
    }
    return options;
  }

  function buildCard(pin, index, total) {
    var article = el('article', 'pin-card pin-' + (pin.size === 'full' ? 'full' : 'half'));
    article.dataset.id = pin.id;
    var card = el('div', 'card');
    var body = el('div', 'card-body');

    var head = el('header', 'pin-head');
    head.appendChild(el('h5', 'pin-title', pin.title));
    var tools = el('div', 'pin-tools');
    tools.setAttribute('data-export-ignore', '');
    [
      { action: 'up', icon: 'fa-arrow-up', label: 'Move up', disabled: index === 0 },
      { action: 'down', icon: 'fa-arrow-down', label: 'Move down', disabled: index === total - 1 },
      { action: 'edit', icon: 'fa-pen', label: 'Edit title, description and size' },
      { action: 'remove', icon: 'fa-trash', label: 'Remove from Validate' }
    ].forEach(function (tool) {
      var button = el('button', 'pin-tool');
      button.type = 'button';
      button.dataset.action = tool.action;
      button.title = tool.label;
      button.setAttribute('aria-label', tool.label);
      button.disabled = !!tool.disabled;
      button.innerHTML = '<i class="fas ' + tool.icon + '"></i>';
      tools.appendChild(button);
    });
    head.appendChild(tools);
    body.appendChild(head);

    if (pin.showQuestion && pin.question) { body.appendChild(el('p', 'pin-question', 'Question: ' + pin.question)); }
    if (pin.note) { body.appendChild(el('p', 'pin-note', pin.note)); }

    if (pin.kind === 'chart') {
      var wrap = el('div', 'pin-chart');
      wrap.appendChild(document.createElement('canvas'));
      body.appendChild(wrap);
    } else {
      var content = el('div', 'pin-content');
      content.innerHTML = fmt.sanitizeHtml(pin.html);
      body.appendChild(content);
    }

    var date = pin.createdAt ? new Date(pin.createdAt) : null;
    body.appendChild(el('footer', 'pin-footer',
      'From Ask Bot' + (date && !isNaN(date) ? ' · ' + date.toLocaleDateString() : '')));
    card.appendChild(body);
    article.appendChild(card);
    return article;
  }

  function render() {
    if (!root) { return; }
    var dataset = root.dataset.dataset;
    var pins = loadPins(dataset);

    charts.forEach(function (chart) { chart.destroy(); });
    charts = [];
    grid.innerHTML = '';
    root.hidden = pins.length === 0;

    pins.forEach(function (pin, index) {
      var card = buildCard(pin, index, pins.length);
      grid.appendChild(card);
      if (pin.kind === 'chart' && typeof Chart !== 'undefined' && pin.chart) {
        var chartData = JSON.parse(JSON.stringify(pin.chart.data));
        applyDashboardColorsToChatChart(chartData);
        charts.push(new Chart(card.querySelector('canvas'), {
          data: chartData,
          options: chartOptions(!!pin.chart.isRadial)
        }));
      }
    });
    document.dispatchEvent(new CustomEvent('pinboard:changed', { detail: { count: pins.length } }));
  }

  // ---------- Toast ----------
  var toastTimer = null;
  function showToast(message, linkLabel, onLink) {
    var toast = document.getElementById('pinToast');
    if (!toast) {
      toast = el('div', 'pin-toast');
      toast.id = 'pinToast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.innerHTML = '';
    toast.appendChild(el('span', null, message));
    if (linkLabel) {
      var link = el('button', 'pin-toast-link', linkLabel);
      link.type = 'button';
      link.addEventListener('click', function () { toast.classList.remove('show'); onLink(); });
      toast.appendChild(link);
    }
    toast.classList.add('show');
    global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () { toast.classList.remove('show'); }, 6000);
  }

  function showValidate() {
    document.dispatchEvent(new CustomEvent('workspace:setview', { detail: { view: 'validate', scrollTo: 'pinboard' } }));
  }

  // ---------- Composer dialog ----------
  var modal = null;

  function buildModal() {
    modal = el('div', 'pin-modal');
    modal.hidden = true;
    modal.innerHTML =
      '<form class="pin-modal-box" role="dialog" aria-modal="true" aria-labelledby="pinModalHeading">' +
        '<h5 id="pinModalHeading" class="pin-modal-heading">Add to Validate</h5>' +
        '<label class="pin-field">Title' +
          '<input type="text" name="title" maxlength="80" required autocomplete="off"></label>' +
        '<label class="pin-field">Description <span class="pin-optional">(optional)</span>' +
          '<textarea name="note" rows="3" maxlength="500"></textarea></label>' +
        '<div class="pin-modal-row">' +
          '<label class="pin-field">Card size' +
            '<select name="size"><option value="half">Half width</option><option value="full">Full width</option></select></label>' +
          '<label class="pin-check"><input type="checkbox" name="showQuestion"> Show my question on the card</label>' +
        '</div>' +
        '<div class="pin-modal-actions">' +
          '<button type="button" class="pin-btn pin-btn-ghost" data-cancel>Cancel</button>' +
          '<button type="submit" class="pin-btn pin-btn-primary" data-submit>Add to Validate</button>' +
        '</div>' +
      '</form>';
    document.body.appendChild(modal);

    modal.addEventListener('mousedown', function (event) { if (event.target === modal) { closeModal(); } });
    modal.querySelector('[data-cancel]').addEventListener('click', closeModal);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modal.hidden) { closeModal(); }
    });
  }

  var lastFocus = null;
  function closeModal() {
    modal.hidden = true;
    if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
  }

  // opts: { dataset, payload, question, onSaved }  to add a new pin
  //       { dataset, pin, onSaved }                to edit an existing pin
  function openComposer(opts) {
    if (!modal) { buildModal(); }
    var editing = !!opts.pin;
    var pin = opts.pin;
    var payload = opts.payload || {};
    var question = editing ? pin.question : opts.question;
    var isChart = editing ? pin.kind === 'chart' : payload.kind === 'chart';
    var isRadial = editing ? !!(pin.chart && pin.chart.isRadial) : !!payload.isRadial;

    var form = modal.querySelector('form');
    form.reset();
    form.elements.title.value = editing ? pin.title : defaultTitle(question);
    form.elements.note.value = editing ? (pin.note || '') : '';
    form.elements.size.value = editing ? pin.size : (isChart && !isRadial ? 'full' : 'half');
    form.elements.showQuestion.checked = editing ? !!pin.showQuestion : false;
    form.elements.showQuestion.disabled = !question;
    form.querySelector('.pin-modal-heading').textContent = editing ? 'Edit card' : 'Add to Validate';
    form.querySelector('[data-submit]').textContent = editing ? 'Save changes' : 'Add to Validate';

    form.onsubmit = function (event) {
      event.preventDefault();
      var title = form.elements.title.value.trim();
      if (!title) { form.elements.title.focus(); return; }
      var fields = {
        title: title,
        note: form.elements.note.value.trim(),
        size: form.elements.size.value,
        showQuestion: form.elements.showQuestion.checked && !!question
      };
      var pins = loadPins(opts.dataset);
      if (editing) {
        pins = pins.map(function (item) { return item.id === pin.id ? Object.assign({}, item, fields) : item; });
      } else {
        pins.push(Object.assign({
          id: newId(),
          kind: payload.kind,
          html: payload.kind === 'text' ? payload.html : undefined,
          chart: payload.kind === 'chart' ? { data: payload.chartData, isRadial: !!payload.isRadial } : undefined,
          question: question || '',
          createdAt: new Date().toISOString()
        }, fields));
      }
      if (!savePins(opts.dataset, pins)) { return; }
      closeModal();
      render();
      if (opts.onSaved) { opts.onSaved(); }
      if (!editing) { showToast('Added to Validate.', 'View in Validate', showValidate); }
    };

    lastFocus = document.activeElement;
    modal.hidden = false;
    form.elements.title.focus();
    form.elements.title.select();
  }

  // ---------- Card actions ----------
  if (grid) {
    grid.addEventListener('click', function (event) {
      var button = event.target.closest('.pin-tool');
      if (!button || button.disabled) { return; }
      var dataset = root.dataset.dataset;
      var id = button.closest('.pin-card').dataset.id;
      var pins = loadPins(dataset);
      var index = pins.findIndex(function (item) { return item.id === id; });
      if (index < 0) { return; }

      switch (button.dataset.action) {
        case 'edit':
          openComposer({ dataset: dataset, pin: pins[index] });
          return;
        case 'remove':
          if (!global.confirm('Remove "' + pins[index].title + '" from Validate?')) { return; }
          pins.splice(index, 1);
          break;
        case 'up':
          if (index > 0) { pins.splice(index - 1, 0, pins.splice(index, 1)[0]); }
          break;
        case 'down':
          if (index < pins.length - 1) { pins.splice(index + 1, 0, pins.splice(index, 1)[0]); }
          break;
      }
      savePins(dataset, pins);
      render();
    });
  }

  global.Pinboard = { openComposer: openComposer, render: render };
  render();
})(window);
