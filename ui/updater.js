// Mises à jour : ce fichier ne fait rien dans un navigateur.
// Dans l'application Windows (Tauri), il interroge GitHub et installe la nouvelle version.
(() => {
  'use strict';

  const tauri = window.__TAURI__;
  const invoke = tauri && tauri.core && tauri.core.invoke;
  if (!invoke) return;

  const btns = [
    { btn: document.getElementById('updateBtn'), label: document.getElementById('updateLabel') },
    { btn: document.getElementById('updateBtnHome'), label: document.getElementById('updateLabelHome') },
  ].filter((b) => b.btn && b.label);
  if (!btns.length) return;

  let version = '';
  let pending = null;
  let busy = false;
  let idleTimer = null;
  let state = 'idle';
  let tip = 'Vérifier les mises à jour';

  function setState(st, text, title) {
    state = st;
    if (title !== undefined) tip = title;
    for (const { btn, label } of btns) {
      btn.hidden = false;
      btn.dataset.state = st;
      btn.disabled = busy;
      label.textContent = text;
      btn.title = tip;
    }
  }

  function idle() {
    busy = false;
    setState('idle', 'v' + version, 'Vérifier les mises à jour');
  }

  function startInstall() {
    if (busy || !pending) return;
    busy = true;
    setState('downloading', 'Téléchargement…', 'Téléchargement de la version ' + pending.version);
    invoke('install_update', { url: pending.url }).catch((err) => {
      busy = false;
      setState('error', 'Réessayer', 'Téléchargement impossible : ' + err);
    });
  }

  function install() {
    if (busy || !pending) return;
    // Demande confirmation si la toile n'est pas enregistrée (géré par app.js).
    const ask = window.__strokRequestUpdate;
    if (typeof ask === 'function') ask(startInstall);
    else startInstall();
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
            if (state === 'none' && !busy) idle();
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

  for (const { btn } of btns) {
    btn.addEventListener('click', () => {
      if (state === 'available') install();
      else if (state === 'error') {
        if (pending) install();
        else check(false);
      } else if (state === 'idle' || state === 'none') check(false);
    });
  }

  tauri.event.listen('update-progress', (e) => {
    if (state !== 'downloading') return;
    const p = e.payload || {};
    const total = Number(p.total) || 0;
    const done = Number(p.done) || 0;
    const text = total > 0
      ? 'Téléchargement ' + Math.min(100, Math.round((done / total) * 100)) + ' %'
      : 'Téléchargement…';
    for (const { label } of btns) label.textContent = text;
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
        if (!busy && state === 'idle') check(true);
      }, 5000);
    })
    .catch(() => {});
})();
