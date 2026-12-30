// Récupère la dernière version publiée sur GitHub et met à jour les liens.
(function () {
  var API = 'https://api.github.com/repos/nolanofficiel/dessin/releases/latest';

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function sizeMo(bytes) {
    return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo';
  }

  fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (rel) {
      if (!rel || !rel.tag_name) return;
      var ver = String(rel.tag_name).replace(/^v/i, '');
      setText('verNum', ver);
      setText('verNum2', ver);

      var assets = Array.isArray(rel.assets) ? rel.assets : [];
      var exe = null;
      for (var i = 0; i < assets.length; i++) {
        if (/setup\.exe$/i.test(assets[i].name)) { exe = assets[i]; break; }
      }
      if (!exe) return;

      ['dlTop', 'dlBottom'].forEach(function (id) {
        var a = document.getElementById(id);
        if (a) a.href = exe.browser_download_url;
      });

      var extra = sizeMo(exe.size);
      if (rel.published_at) {
        var d = new Date(rel.published_at);
        if (!isNaN(d)) {
          extra += ' · publiée le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        }
      }
      var info = document.getElementById('dlInfo');
      if (info) info.textContent = exe.name + ' · ' + extra;
      var note = document.getElementById('dlNote');
      if (note) note.textContent = 'Installateur .exe · ' + extra + ' · mises à jour automatiques';
    })
    .catch(function () { /* garde les liens vers la page des versions */ });
})();
