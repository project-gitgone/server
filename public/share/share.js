(function () {
  var reveal = document.getElementById('reveal');
  var result = document.getElementById('result');
  var content = document.getElementById('content');
  var copy = document.getElementById('copy');
  var error = document.getElementById('error');
  var intro = document.getElementById('intro');
  var id = location.pathname.split('/').pop();
  var key = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);

  function fail(message) {
    error.textContent = message;
    error.hidden = false;
    reveal.hidden = true;
  }

  function bytes(value) {
    var text = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4));
    var out = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out;
  }

  if (!key) fail('This link is incomplete: copy the whole link, including the part after #.');

  reveal.addEventListener('click', function () {
    reveal.disabled = true;
    fetch('/api/shares/' + encodeURIComponent(id) + '/open', { method: 'POST' })
      .then(function (response) {
        if (!response.ok) throw new Error('gone');
        return response.json();
      })
      .then(function (body) {
        var parts = body.payload.split('.');
        return crypto.subtle
          .importKey('raw', bytes(key), 'AES-GCM', false, ['decrypt'])
          .then(function (cryptoKey) {
            return crypto.subtle.decrypt(
              { name: 'AES-GCM', iv: bytes(parts[1]), additionalData: new TextEncoder().encode('gitgone/share/v1') },
              cryptoKey,
              bytes(parts[2])
            );
          });
      })
      .then(function (plain) {
        content.textContent = new TextDecoder().decode(plain);
        result.hidden = false;
        reveal.hidden = true;
        intro.textContent = 'This secret has now been deleted from the server. Save it somewhere safe.';
      })
      .catch(function (cause) {
        fail(
          cause && cause.message === 'gone'
            ? 'This link was already opened, or it expired. Ask the sender for a new one.'
            : 'This secret could not be decrypted: the link is incomplete or was changed.'
        );
      });
  });

  copy.addEventListener('click', function () {
    navigator.clipboard.writeText(content.textContent).then(function () {
      copy.textContent = 'Copied';
      setTimeout(function () {
        copy.textContent = 'Copy';
      }, 1500);
    });
  });
})();
