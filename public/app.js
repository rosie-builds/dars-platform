(function () {
  // auto-dismiss flash toasts
  document.querySelectorAll('.toast').forEach(function (el) {
    setTimeout(function () { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(function () { el.remove(); }, 420); }, 5200);
  });

  // confirm destructive actions
  document.querySelectorAll('[data-confirm]').forEach(function (el) {
    el.addEventListener('submit', function (ev) {
      if (!window.confirm(el.getAttribute('data-confirm'))) ev.preventDefault();
    });
  });

  // quick-fill demo credentials
  document.querySelectorAll('[data-demo-email]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var form = document.querySelector('#auth-form');
      if (!form) return;
      form.querySelector('[name=email]').value = btn.getAttribute('data-demo-email');
      form.querySelector('[name=password]').value = btn.getAttribute('data-demo-password');
      form.querySelector('[name=email]').focus();
    });
  });

  // show the picked file name next to the custom upload button
  document.querySelectorAll('.file-pick input[type=file]').forEach(function (input) {
    input.addEventListener('change', function () {
      var nameEl = input.closest('.file-pick').querySelector('[data-file-name]');
      if (nameEl) nameEl.textContent = input.files && input.files[0] ? input.files[0].name : nameEl.getAttribute('data-empty') || '';
    });
  });

  // quiz countdown
  var timer = document.querySelector('[data-time-left]');
  if (timer) {
    var left = parseInt(timer.getAttribute('data-time-left'), 10);
    var tick = function () {
      if (left <= 0) { timer.textContent = timer.getAttribute('data-time-up'); return; }
      var m = Math.floor(left / 60), s = left % 60;
      timer.textContent = m + ':' + (s < 10 ? '0' + s : s);
      left -= 1;
      setTimeout(tick, 1000);
    };
    tick();
  }

  // copy to clipboard (payment reference)
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      if (navigator.clipboard) navigator.clipboard.writeText(text);
      var old = btn.textContent;
      btn.textContent = btn.getAttribute('data-copied') || 'Copied';
      setTimeout(function () { btn.textContent = old; }, 1400);
    });
  });

  // show the right payment panel
  var methodInputs = document.querySelectorAll('input[name=method]');
  var panels = document.querySelectorAll('[data-method-panel]');
  var sync = function () {
    var sel = document.querySelector('input[name=method]:checked');
    var v = sel ? sel.value : 'card';
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-method-panel') !== v; });
  };
  if (methodInputs.length) { methodInputs.forEach(function (i) { i.addEventListener('change', sync); }); sync(); }
})();
