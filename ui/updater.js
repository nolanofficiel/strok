// Mises à jour : ce fichier ne fait rien dans un navigateur.
// Dans l'application Rust (Tauri), il interroge GitHub et installe la nouvelle version.
(() => {
  'use strict';

  const tauri = window.__TAURI__;
  const btn = document.getElementById('updateBtn');
  const label = document.getElementById('updateLabel');
  if (!tauri || !tauri.core || !btn || !label) return;

  const invoke = tauri.core.invoke;
  let version = '';
  let pending = null;
  let busy = false;
  let idleTimer = null;

  function setState(state, text, title) {
    btn.hidden = false;
    btn.dataset.state = state;
    btn.disabled = busy;
    label.textContent = text;
    if (title !== undefined) btn.title = title;
  }

  function idle() {
    busy = false;
    setState('idle', 'v' + version, 'Vérifier les mises à jour');
  }

  function install() {
    if (busy || !pending) return;
    busy = true;
    setState('downloading', 'Téléchargement…', 'Téléchargement de la version ' + pending.version);
    invoke('install_update', { url: pending.url }).catch((err) => {
      busy = false;
      setState('error', 'Réessayer', 'Téléchargement impossible : ' + err);
    });
  }

  function check(silent) {
    if (busy) return;
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    busy = true;
    pending = null;
    setState('checking', 'Vérification…', 'Recherche d’une mise à jour');
    invoke('check_update')
      .then((info) => {
        if (info) {
          pending = info;
          busy = false;
          const notes = info.notes ? '\n\n' + info.notes.slice(0, 300) : '';
          setState(
            'available',
            'Mettre à jour ' + info.version,
            'Version ' + info.version + ' disponible. Cliquez pour installer.' + notes
          );
        } else {
          busy = false;
          setState('none', 'À jour', 'Vous avez la dernière version (' + version + ')');
          idleTimer = setTimeout(() => {
            idleTimer = null;
            if (btn.dataset.state === 'none' && !busy) idle();
          }, 3000);
        }
      })
      .catch((err) => {
        busy = false;
        pending = null;
        if (silent) {
          idle();
        } else {
          setState('error', 'Réessayer', 'Vérification impossible : ' + err);
        }
      });
  }

  btn.addEventListener('click', () => {
    const st = btn.dataset.state;
    if (st === 'available') install();
    else if (st === 'error') {
      if (pending) install();
      else check(false);
    } else if (st === 'idle' || st === 'none') check(false);
  });

  tauri.event.listen('update-progress', (e) => {
    if (btn.dataset.state !== 'downloading') return;
    const p = e.payload || {};
    const total = Number(p.total) || 0;
    const done = Number(p.done) || 0;
    if (total > 0) {
      label.textContent = 'Téléchargement ' + Math.min(100, Math.round((done / total) * 100)) + ' %';
    } else {
      label.textContent = 'Téléchargement…';
    }
  });

  tauri.event.listen('update-installing', () => {
    busy = true;
    setState('installing', 'Installation…', 'L’application va redémarrer dans un instant');
  });

  tauri.event.listen('update-error', (e) => {
    busy = false;
    setState('error', 'Réessayer', 'Mise à jour impossible : ' + (e.payload || 'erreur inconnue'));
  });

  invoke('app_version')
    .then((v) => {
      version = v;
      idle();
      setTimeout(() => {
        if (!busy && btn.dataset.state === 'idle') check(true);
      }, 5000);
    })
    .catch(() => {});
})();
