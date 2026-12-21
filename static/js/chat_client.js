// Chat client for the workspace "Ask Bot" panel.
// Messages go to /get_val_llmresponse (JSON: text answer or chart definition) for the dataset in #sidechatpanel.
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  ready(function () {
    var form = document.querySelector('.msger-inputarea');
    var input = document.getElementById('textInput');
    var chat = document.querySelector('.chat-container');
    if (!form || !input || !chat) { return; }

    var fmt = window.ChatFormat;
    var ERROR_HTML = '<div class="chat-md"><p><span class="chat-error-badge">Error</span> ' +
      'There was a problem generating the response. Please try rephrasing the prompt.</p></div>';

    function scrollToEnd() {
      chat.scrollTop = chat.scrollHeight;
    }

    function addMessage(kind, innerHtml) {
      var row = document.createElement('div');
      row.className = kind + '-message';
      row.innerHTML = '<div class="' + kind + '-icon"></div>' +
        '<div class="' + kind + '-message-bubble">' + innerHtml + '</div>';
      chat.appendChild(row);
      scrollToEnd();
      return row;
    }

    function addTyping() {
      var row = document.createElement('div');
      row.className = 'bot-message chat-typing';
      row.innerHTML = '<div class="bot-icon"></div><div class="bot-message-bubble">' +
        '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div>';
      chat.appendChild(row);
      scrollToEnd();
      return row;
    }

    function getTarget() {
      var panel = document.getElementById('sidechatpanel');
      return { endpoint: '/get_val_llmresponse', table: panel ? panel.dataset.table : '', isChart: true };
    }

    // Adds the "Add to Validate" action under a successful bot answer.
    // payload: { kind: 'text', html } or { kind: 'chart', chartData, isRadial }
    function addPinAction(row, payload, question) {
      if (!window.Pinboard) { return; }
      var actions = document.createElement('div');
      actions.className = 'chat-actions';
      actions.setAttribute('data-export-ignore', '');
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'chat-pin-btn';
      button.innerHTML = '<i class="fas fa-thumbtack"></i> Add to Validate';
      button.addEventListener('click', function () {
        var panel = document.getElementById('sidechatpanel');
        window.Pinboard.openComposer({
          dataset: panel ? panel.dataset.table : '',
          payload: payload,
          question: question,
          onSaved: function () {
            button.disabled = true;
            button.innerHTML = '<i class="fas fa-check"></i> Added to Validate';
          }
        });
      });
      actions.appendChild(button);
      row.querySelector('.bot-message-bubble').appendChild(actions);
    }

    function showText(text, question) {
      if (text === null || text === undefined || String(text).trim() === '' || text === 'ERROR') {
        addMessage('bot', ERROR_HTML);
      } else {
        var html = fmt.renderChatText(text);
        var row = addMessage('bot', html);
        addPinAction(row, { kind: 'text', html: html }, question);
      }
    }

    function showChart(result, question) {
      var canvasId = 'chatcanvas_' + Date.now();
      var row = addMessage('bot', '<div class="chat-chart"><canvas id="' + canvasId + '"></canvas></div>');
      var chartData = JSON.parse(result.chart_json_data);
      var firstType = chartData.datasets && chartData.datasets[0] && chartData.datasets[0].type;
      var isRadial = firstType === 'doughnut' || firstType === 'pie';
      var textColor = '#1f3a44';
      var gridColor = 'rgba(17, 67, 86, 0.12)';
      applyDashboardColorsToChatChart(chartData);
      var options = {
        responsive: true,
        maintainAspectRatio: false,
        color: textColor,
        plugins: { legend: { display: true, position: 'bottom', align: 'center', labels: { color: textColor } } }
      };
      if (!isRadial) {
        options.scales = {
          x: { ticks: { color: textColor }, grid: { color: gridColor } },
          y: { beginAtZero: true, ticks: { color: textColor }, grid: { color: gridColor } }
        };
      }
      new Chart(document.getElementById(canvasId), { data: chartData, options: options });
      // Chart.js decorates the data it is given, so pin a clean, already-coloured copy
      addPinAction(row, { kind: 'chart', chartData: JSON.parse(JSON.stringify(chartData)), isRadial: isRadial }, question);
      scrollToEnd();
    }

    function showResponse(target, body, question) {
      if (!target.isChart) {
        showText(body, question);
        return;
      }
      var result = JSON.parse(body);
      if (result.chart_type !== 'text' && result.chart_json_data && typeof Chart !== 'undefined') {
        showChart(result, question);
      } else {
        showText(result.text_to_display, question);
      }
    }

    // Suggested questions: a click loads the question into the input; the user then presses send.
    var sendButton = form.querySelector('.msger-send-btn');
    var suggest = document.getElementById('chatSuggest');
    if (suggest) {
      var suggestList = document.getElementById('chatSuggestList');
      var toggle = suggest.querySelector('.chat-suggest-toggle');

      suggest.addEventListener('click', function (event) {
        var chip = event.target.closest('.chat-suggest-btn');
        if (!chip) { return; }
        input.value = chip.dataset.question;
        input.focus();
        suggest.querySelectorAll('.chat-suggest-btn.selected').forEach(function (other) { other.classList.remove('selected'); });
        chip.classList.add('selected');
        if (sendButton) { sendButton.classList.add('ready'); }
      });

      toggle.addEventListener('click', function () {
        var collapsed = suggestList.hidden = !suggestList.hidden;
        toggle.setAttribute('aria-expanded', String(!collapsed));
        toggle.querySelector('span').textContent = collapsed ? 'Show' : 'Hide';
        suggest.classList.toggle('collapsed', collapsed);
      });

      input.addEventListener('input', function () {
        if (sendButton) { sendButton.classList.toggle('ready', input.value.trim() !== ''); }
        suggest.querySelectorAll('.chat-suggest-btn.selected').forEach(function (chip) {
          if (chip.dataset.question !== input.value) { chip.classList.remove('selected'); }
        });
      });
    }

    function clearSuggestionState() {
      if (sendButton) { sendButton.classList.remove('ready'); }
      if (suggest) {
        suggest.querySelectorAll('.chat-suggest-btn.selected').forEach(function (chip) { chip.classList.remove('selected'); });
      }
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var message = input.value.trim();
      if (!message) { return; }

      addMessage('user', fmt.escapeHtml(message));
      input.value = '';
      clearSuggestionState();
      var typing = addTyping();
      var target = getTarget();
      var query = new URLSearchParams({ msg: message, table_selected: target.table });

      fetch(target.endpoint + '?' + query.toString())
        .then(function (response) {
          if (!response.ok) { throw new Error('HTTP ' + response.status); }
          return response.text();
        })
        .then(function (body) {
          typing.remove();
          showResponse(target, body, message);
        })
        .catch(function (error) {
          typing.remove();
          addMessage('bot', ERROR_HTML);
          console.error('Chat request failed:', error);
        });
    });
  });
})();
