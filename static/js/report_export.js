// Download report: exports the Validate view (KPIs, validation text, charts and pinned insights)
// as one self-contained HTML file. Charts are embedded as images, so the file works offline.
(function () {
  'use strict';

  var button = document.getElementById('downloadReportBtn');
  var workspace = document.getElementById('workspace');
  var panel = document.getElementById('panel-validate');
  if (!button || !workspace || !panel) { return; }

  var REPORT_CSS = [
    '*{box-sizing:border-box}',
    'body{margin:0;background:#f0f0f0;color:#212529;font-family:"Segoe UI",Tahoma,Geneva,Verdana,sans-serif;line-height:1.5}',
    '.report-header{background:rgb(17,67,86);color:#fff;padding:22px 32px}',
    '.report-header h1{margin:0 0 4px;font-size:1.6rem;font-weight:600}',
    '.report-meta{margin:0;color:#c9dce3;font-size:.9rem}',
    '.report-main{max-width:1140px;margin:0 auto;padding:24px 16px 40px}',
    '.container{width:100%;margin-bottom:16px}',
    '.row{display:flex;flex-wrap:wrap;margin:0 -8px}',
    '.row>[class*="col-"]{width:100%;padding:0 8px;margin-bottom:8px}',
    '.col-6{width:50%!important}',
    '@media (min-width:992px){.col-lg-3{width:25%!important}.col-lg-5{width:41.6667%!important}.col-lg-7{width:58.3333%!important}}',
    '.card{background:#fff;border:1px solid rgba(0,0,0,.125);border-radius:6px;box-shadow:0 2px 6px rgba(0,0,0,.12)}',
    '.card-body{padding:16px}',
    '.card-title{margin:0 0 8px;font-size:1.15rem}',
    '.card-text{margin:0 0 8px}',
    '.headstats{text-align:center;height:calc(100% - 8px)}',
    '.headstats .card-text{font-size:1.2rem}',
    '.mt-4{margin-top:24px}',
    '.text-right{text-align:right}',
    '.blockquote-footer{color:#6c757d;font-size:.85rem}',
    '.badge{display:inline-block;padding:.3em .6em;margin:0 4px 4px 0;border-radius:4px;color:#fff;font-size:.85rem;font-weight:600}',
    '.badge-primary{background:#007bff}.badge-success{background:#28a745}.badge-info{background:#17a2b8}.badge-secondary{background:#6c757d}',
    'h3{font-size:1.5rem;margin:16px 0 8px}',
    'img.report-chart{display:block;width:100%;height:auto;max-width:100%}',
    '.pinboard-head{margin:24px 0 12px}',
    '.pinboard-head h3{margin:0}.pinboard-hint{display:none}',
    '.pin-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}',
    '.pin-full{grid-column:1/-1}',
    '@media (max-width:767px){.pin-grid{grid-template-columns:minmax(0,1fr)}}',
    '.pin-card .card{height:100%}',
    '.pin-title{margin:0 0 8px;font-size:1.1rem;font-weight:600;color:rgb(17,67,86)}',
    '.pin-question{margin:0 0 8px;color:#5a6b73;font-size:.85rem;font-style:italic}',
    '.pin-note{margin:0 0 10px}',
    '.pin-footer{margin-top:10px;color:#8a979d;font-size:.78rem}',
    '.pin-content table{width:100%;border-collapse:collapse;font-size:.88rem;margin-bottom:8px}',
    '.pin-content th,.pin-content td{padding:4px 8px;border:1px solid rgba(17,67,86,.2);text-align:left}',
    '.pin-content th{background:rgba(135,167,167,.35)}',
    '.pin-content ul,.pin-content ol{padding-left:1.25rem}',
    '.report-footer{max-width:1140px;margin:0 auto;padding:0 16px 32px;color:#8a979d;font-size:.8rem}',
    '@media print{body{background:#fff}.card{box-shadow:none;break-inside:avoid}img.report-chart{break-inside:avoid}}'
  ].join('\n');

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatRange() {
    var start = workspace.dataset.start;
    var end = workspace.dataset.end;
    return start && end ? 'Date range: ' + start + ' to ' + end : '';
  }

  function buildBody() {
    var clone = panel.cloneNode(true);
    var live = panel.querySelectorAll('canvas');
    var copies = clone.querySelectorAll('canvas');
    live.forEach(function (canvas, index) {
      var image = document.createElement('img');
      image.className = 'report-chart';
      image.alt = 'Chart';
      try {
        image.src = canvas.toDataURL('image/png');
      } catch (error) {
        console.error('Could not export chart:', error);
      }
      copies[index].replaceWith(image);
    });
    clone.querySelectorAll('[data-export-ignore], script').forEach(function (node) { node.remove(); });
    // Chart wrappers have a fixed height in the app; the exported image sizes itself
    clone.querySelectorAll('.pin-chart').forEach(function (node) { node.style.height = 'auto'; });
    return clone.innerHTML;
  }

  function buildReport() {
    var label = workspace.dataset.label || workspace.dataset.dataset;
    var title = 'Data Validation Report - ' + label;
    var meta = ['Generated ' + new Date().toLocaleString(), formatRange()].filter(Boolean).join(' · ');
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + escapeHtml(title) + '</title>\n<style>\n' + REPORT_CSS + '\n</style>\n</head>\n<body>\n' +
      '<header class="report-header"><h1>' + escapeHtml(title) + '</h1><p class="report-meta">' + escapeHtml(meta) + '</p></header>\n' +
      '<main class="report-main">\n' + buildBody() + '\n</main>\n' +
      '<footer class="report-footer">HR Analytics &middot; generated from the validation workspace.</footer>\n' +
      '</body>\n</html>\n';
  }

  function stamp() {
    var now = new Date();
    function pad(n) { return String(n).padStart(2, '0'); }
    return now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate());
  }

  button.addEventListener('click', function () {
    var html = buildReport();
    var url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = 'validation_report_' + workspace.dataset.dataset + '_' + stamp() + '.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });
})();
