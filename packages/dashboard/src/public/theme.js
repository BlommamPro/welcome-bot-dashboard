const panel = document.createElement('details');
panel.className = 'theme';
panel.innerHTML = `<summary>Tema</summary><div class="card"><h3>Apariencia</h3>
  <label>Acento<input type="color" id="accent"></label>
  <label>Fondo<input type="color" id="base"></label>
  <div class="tools"><button>Violeta</button><button>Océano</button><button>Rosa</button></div>
  <small>Se guarda en este navegador.</small></div>`;
(document.querySelector('header') || document.body).append(panel);
const palette = [['#9767ff','#101018'],['#28bdc9','#081821'],['#ef78bc','#1b101e']];
const pickers = panel.querySelectorAll('input');
function paint(colors) {
  pickers.forEach((el,i) => {
    el.value = colors[i];
    document.documentElement.style.setProperty('--' + el.id, el.value);
  });
  try { localStorage.setItem('welcome-theme', JSON.stringify(colors)); } catch {}
}
panel.querySelectorAll('button').forEach((btn,i) => btn.onclick = () => paint(palette[i]));
panel.oninput = () => paint(Array.from(pickers, el => el.value));
document.addEventListener('click', e => { if (!panel.contains(e.target)) panel.open = false; });
try { paint(JSON.parse(localStorage.getItem('welcome-theme')) || palette[0]); }
catch { paint(palette[0]); }
