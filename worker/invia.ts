/** La pagina /invia: riceve il pacchetto dal plugin di Figma (nell'indirizzo, dopo #, oppure incollato) e lo manda a /api/figma. */
export const INVIA = `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Figma → gioco</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #14161c; color: #eef0f4; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { width: min(680px, calc(100vw - 48px)); padding: 32px 0; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  #state { margin: 0 0 20px; font-size: 18px; }
  .ok { color: #7fe0a0; } .bad { color: #ff8f8f; } .wait { color: #ffd479; }
  ul { margin: 0 0 20px; padding-left: 20px; } li { margin: 4px 0; overflow-wrap: anywhere; } li small { display: block; color: #a8afbd; }
  #code { display: inline-block; padding: 6px 14px; border-radius: 8px; background: #23262f; font: 600 22px/1.4 ui-monospace, Menlo, monospace; letter-spacing: 2px; user-select: all; }
  textarea { box-sizing: border-box; width: 100%; height: 140px; padding: 10px; border-radius: 8px; border: 1px solid #3a3f4c; background: #1b1e26; color: inherit; font: 13px ui-monospace, Menlo, monospace; }
  button { margin-top: 10px; padding: 10px 18px; border: 0; border-radius: 8px; background: #7fb2ff; color: #0c1220; font: 600 15px system-ui, sans-serif; cursor: pointer; }
  p { color: #c9ced9; } [hidden] { display: none !important; }
</style>
</head>
<body>
<main>
  <h1>Figma → gioco</h1>
  <p id="state" class="wait" role="status">Leggo il pacchetto…</p>
  <ul id="list"></ul>
  <div id="done" hidden><p>Il plugin in Figma se ne accorge da solo entro pochi secondi. Se non succede, scrivi lì questo codice:</p><span id="code"></span><p>Il sito si aggiorna in un paio di minuti. Questa scheda si può chiudere.</p></div>
  <div id="paste" hidden>
    <p>Non ho ricevuto il pacchetto (succede se è molto grande o se hai appena rifatto l'accesso). Nel plugin è già stato copiato: incollalo qui.</p>
    <textarea id="box" aria-label="Pacchetto copiato dal plugin"></textarea>
    <button id="go">Invia al gioco</button>
  </div>
</main>
<script>
  const $ = (id) => document.getElementById(id);
  const say = (text, kind) => { $('state').textContent = text; $('state').className = kind; };
  const list = (rows) => { $('list').textContent = ''; for (const [head, small] of rows) { const li = document.createElement('li'); li.textContent = head; if (small) { const s = document.createElement('small'); s.textContent = small; li.appendChild(s); } $('list').appendChild(li); } };
  async function unpack(z) {
    const bytes = Uint8Array.from(atob(z.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
  }
  async function send(pack) {
    if (!pack || typeof pack.id !== 'string' || !pack.dump) { say('Questo non è un pacchetto del plugin.', 'bad'); $('paste').hidden = false; return; }
    $('paste').hidden = true; say('Invio al gioco…', 'wait');
    let res, out;
    try { res = await fetch('/api/figma', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: pack.id, dump: pack.dump }) }); out = await res.json(); }
    catch (e) { say('Invio non riuscito: ' + (e && e.message ? e.message : e) + '. Ricarica la pagina e riprova dal plugin.', 'bad'); return; }
    if (!res.ok || !out.ok) { say(out.error || 'Il gioco ha rifiutato il pacchetto.', 'bad'); list((out.problems || []).map((p) => [p])); return; }
    say(out.already ? '✓ Questo pacchetto era già nel gioco.' : out.commit ? '✓ Fatto: ' + out.changes.length + (out.changes.length === 1 ? ' file aggiornato' : ' file aggiornati') + ' nel gioco.' : '✓ Niente da cambiare: il gioco era già così.', 'ok');
    list((out.changes || []).map((c) => [c.file, c.notes.slice(0, 6).join(' · ') + (c.notes.length > 6 ? ' · e altre ' + (c.notes.length - 6) : '')]));
    $('code').textContent = out.code; $('done').hidden = false;
  }
  $('go').addEventListener('click', () => { let pack; try { pack = JSON.parse($('box').value); } catch { pack = null; } send(pack); });
  (async () => {
    const m = /^#z=([A-Za-z0-9_-]+)$/.exec(location.hash);
    history.replaceState(null, '', location.pathname);
    if (!m) { say('In attesa del pacchetto', 'wait'); $('paste').hidden = false; return; }
    let pack; try { pack = await unpack(m[1]); } catch { pack = null; }
    send(pack);
  })();
</script>
</body>
</html>
`;
