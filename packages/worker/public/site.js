// Copy buttons, the contact form, and /leaderboard landing on the board.
(function () {
  var copied = document.getElementById('copied');
  document.querySelectorAll('[data-cmd]').forEach(function (b) {
    b.addEventListener('click', function () {
      var cmd = b.dataset.cmd;
      function say(short, long) {
        copied.textContent = long;
        b.textContent = short;
        setTimeout(function () { b.textContent = cmd; }, 1600);
      }
      var p = navigator.clipboard ? navigator.clipboard.writeText(cmd) : Promise.reject();
      p.then(function () { say('Copied', 'Copied: ' + cmd); }, function () { say('Copy blocked, type it', 'Your browser blocked the copy. Type: ' + cmd); });
    });
  });

  if (location.pathname === '/leaderboard' && !location.hash) {
    var board = document.getElementById('board');
    if (board) board.scrollIntoView();
  }

  var box = document.getElementById('contact');
  if (!box) return;
  function open() { if (location.hash === '#contact') box.open = true; }
  open();
  addEventListener('hashchange', open);

  var form = document.getElementById('contact-form');
  var status = form.querySelector('.status');
  var send = form.querySelector('button');
  function say(text, bad) { status.className = bad ? 'status err' : 'status'; status.textContent = text; }
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    say('Sending');
    send.disabled = true;
    try {
      var r = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (r.ok) { form.reset(); say('Sent. Thank you.'); }
      else {
        var j = await r.json().catch(function () { return {}; });
        say('Not sent: ' + (j.error || 'server error ' + r.status), true);
      }
    } catch (_) {
      say('Not sent: no connection. Try again, or use the address below.', true);
    }
    send.disabled = false;
  });
})();
