// Help page: audience switch (Everything / Business / Technical) and contents highlighting.
(function () {
  'use strict';

  var page = document.getElementById('helpPage');
  if (!page) { return; }

  var buttons = page.querySelectorAll('.help-aud-btn');
  var tocLinks = Array.prototype.slice.call(page.querySelectorAll('.help-toc a'));
  var sections = tocLinks
    .map(function (link) { return document.getElementById(link.getAttribute('href').slice(1)); })
    .filter(Boolean);

  function setAudience(audience) {
    page.dataset.audience = audience;
    buttons.forEach(function (button) {
      var active = button.dataset.audience === audience;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    try { window.sessionStorage.setItem('help_audience', audience); } catch (error) { /* storage unavailable */ }
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () { setAudience(button.dataset.audience); });
  });

  var stored = null;
  try { stored = window.sessionStorage.getItem('help_audience'); } catch (error) { /* storage unavailable */ }
  if (stored === 'business' || stored === 'technical') { setAudience(stored); }

  // A deep link into a hidden section (e.g. #askbot-pipeline) switches back to the full view
  function revealHashTarget() {
    var target = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (target && target.offsetParent === null) { setAudience('all'); }
  }
  revealHashTarget();
  window.addEventListener('hashchange', revealHashTarget);

  // Highlight the contents entry of the section being read
  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) { return; }
        tocLinks.forEach(function (link) {
          link.classList.toggle('active', link.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-15% 0px -70% 0px' });
    sections.forEach(function (section) { observer.observe(section); });
  }
})();
