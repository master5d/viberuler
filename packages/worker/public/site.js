// Copy buttons, the story button, the contact form, and /leaderboard landing on the board.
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

  // Instagram and friends take a story only from the phone's share sheet. Where
  // the browser cannot share files, the card is downloaded instead.
  var story = document.getElementById('story');
  if (story) story.addEventListener('click', async function () {
    var note = document.getElementById('story-status');
    note.textContent = 'Drawing the card';
    story.disabled = true;
    try {
      var r = await fetch(story.dataset.img);
      if (!r.ok) throw new Error('image');
      var blob = await r.blob();
      var file = new File([blob], 'viberuler-story.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: story.dataset.text });
          note.textContent = '';
          story.disabled = false;
          return;
        } catch (e) {
          if (e.name === 'AbortError') { note.textContent = ''; story.disabled = false; return; }
        }
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
      note.textContent = 'Saved as ' + file.name;
    } catch (_) {
      note.textContent = 'The card did not load. Check your connection and press again.';
    }
    story.disabled = false;
  });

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
