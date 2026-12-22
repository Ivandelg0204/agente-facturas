// Historia de entrada: quien llega sin contexto entiende el problema antes de usar la demo.
(() => {
  const persona = (x, y, s, { piel, pelo, ropa, corte, gafas, boca = 'M-9 17q9 8 18 0' }) => `<g transform="translate(${x} ${y}) scale(${s})">
    ${{ mono: `<circle cy="-54" r="17" fill="${pelo}"/>`, largo: `<path d="M-41-8c0-60 82-60 82 0v52c-20 10-62 10-82 0z" fill="${pelo}"/>`, corto: '' }[corte]}
    <path d="M-60 122c0-50 18-68 60-68s60 18 60 68z" fill="${ropa}"/><path d="M-13 28v28q13 14 26 0V28z" fill="${piel}"/>
    <ellipse rx="35" ry="39" fill="${piel}"/><path d="M-36-2c-6-40 14-49 36-49s42 9 36 49c-5-13-10-20-17-25-15 8-33 8-43 3-6 6-10 13-12 22z" fill="${pelo}"/>
    <g class="mira"><circle cx="-13" cy="2" r="3" fill="#2a2838"/><circle cx="13" cy="2" r="3" fill="#2a2838"/></g>
    ${gafas ? '<g fill="none"><circle cx="-13" cy="2" r="10.500"/><circle cx="13" cy="2" r="10.500"/><path d="M-2.500 1q2.500-2 5 0"/></g>' : ''}<path d="${boca}" fill="none"/></g>`;
  const MARTA = { piel: '#e9ad84', pelo: '#3b2a3a', ropa: '#1233ff', corte: 'mono', gafas: true };
  const lienzo = (vb, d) => `<svg viewBox="${vb}" stroke="#2a2838" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const pila = (x, n, t) => Array.from({ length: n }, (_, i) => `<g class="cae" style="--i:${i * 2 + t}"><rect x="${x + (i * 7) % 11 - 5}" y="${250 - i * 13}" width="92" height="12" rx="3" fill="${i % 4 === 2 ? '#f2c27f' : '#fff'}"/><path d="M${x + 14} ${256 - i * 13}h${28 + (i * 13) % 30}" stroke="${i % 3 ? '#cfc6ba' : '#1233ff'}"/></g>`).join('');

  const oficina = () => lienzo('0 0 440 330', `${persona(220, 142, 1, { ...MARTA, boca: 'M-9 20q5-6 9 0t9 0' })}
    <path class="gota" d="M264 104c7 9 9 13 9 17a8 8 0 0 1-16 0c0-4 2-8 7-17z" fill="#b9c6ff"/>
    <path d="M176 214l88-4 5 52h-98z" fill="#fff"/><path d="M190 226h34M190 238h56M190 249h44" stroke="#cfc6ba"/><circle cx="172" cy="244" r="11" fill="#e9ad84"/><circle cx="269" cy="244" r="11" fill="#e9ad84"/>
    ${pila(38, 12, 0)}${pila(312, 16, 1)}<path d="M8 264h424" stroke-width="9"/><path d="M48 270v54M392 270v54" stroke-width="7"/>`);
  const FILAS = [['Cambio de aceite × 2', '$330.000'], ['Alineación', '$90.000'], ['Subtotal', '$420.000'], ['IVA', '$79.800'], ['Total a pagar', '$549.800']];
  const juego = () => `<div class="reto"><b>Taller Tres Tuercas</b><small>Factura TT-301</small>${FILAS.map((f, i) => `<button data-fila="${i}"><span>${f[0]}</span><span class="num">${f[1]}</span></button>`).join('')}</div>`;
  const nota = (d, t) => `<div class="nota-flota">${lienzo('0 0 120 84', d)}<b>${t}</b></div>`;
  const recibo = (x, r) => `<path transform="rotate(${r} ${x + 21} 40)" d="M${x} 10h42v60l-7-5-7 5-7-5-7 5-7-5-7 5z" fill="#fff"/><path transform="rotate(${r} ${x + 21} 40)" d="M${x + 9} 24h24M${x + 9} 35h16" stroke="#1233ff"/>`;
  const lios = () => `<div class="lios">
    ${nota(`<ellipse cx="60" cy="66" rx="27" ry="9" fill="#f2c27f"/><ellipse cx="60" cy="54" rx="27" ry="9" fill="#ffd873"/><ellipse cx="60" cy="42" rx="27" ry="9" fill="#f2c27f"/><path d="M96 52V18M96 18l-9 10M96 18l9 10" stroke="#d23b34" stroke-width="5"/>`, 'Pagas de más')}
    ${nota(recibo(22, -8) + recibo(58, 7), 'Pagas dos veces lo mismo')}
    ${nota(`${recibo(39, 0)}<circle cx="86" cy="52" r="19" fill="#ffe5e0"/><path d="M80 47c0-9 13-9 13-1 0 5-7 5-7 10M86 62v.1" fill="none" stroke="#d23b34" stroke-width="4"/>`, 'Pagas algo que no pediste')}</div>`;
  const solucion = () => `<div class="maquina demo" data-cara="lee"></div><ol class="pasos"><li><b>Subes la factura</b> en PDF o en foto</li><li><b>El agente la revisa</b> y te dice si algo está mal</li><li><b>Tú decides</b> si la pagas, la reclamas o la rechazas</li></ol>`;
  const GENTE = [['Pymes', 'con muchos proveedores', { piel: '#c98a5e', pelo: '#2a2838', ropa: '#1f9d57', corte: 'corto' }], ['Contadores', 'con varios clientes', { ...MARTA }], ['Equipos de compras', 'que pagan cada semana', { piel: '#f1c3a0', pelo: '#a8552e', ropa: '#e5574c', corte: 'largo' }]];
  const gente = () => `<div class="gente">${GENTE.map(g => `<figure>${lienzo('-66 -80 132 202', persona(0, 0, 1, g[2]))}<figcaption><b>${g[0]}</b>${g[1]}</figcaption></figure>`).join('')}</div>`;

  const ESCENAS = [
    ['#f7dcb8', oficina, 'Ella es Marta. Su trabajo es pagar facturas.', 'Le llegan en PDF, en papel y en fotos. Antes de pagar, revisa cada una a mano.', 'Siguiente'],
    ['#ccd5ff', juego, '¿Ves el error en esta factura?', 'Marta tiene que encontrarlo antes de pagar. Toca la línea que está mal.', 'Ver el error'],
    ['#ffcfc7', lios, 'Con muchas facturas, los errores se pasan', 'Y cada error le cuesta plata a la empresa.', 'Ver la solución'],
    ['#f2c27f', solucion, 'Este agente las revisa por ti', 'Si algo está mal, te explica qué es y te escribe el reclamo.', '¿Para quién es?'],
    ['#bfe8d1', gente, 'Para quien hoy revisa facturas a mano', 'Empieza con tus facturas. Si no tienes una a la mano, mira un ejemplo.', 'Usar mis facturas'],
  ];
  const d = document.createElement('dialog'); d.id = 'intro'; d.setAttribute('aria-labelledby', 'intro-t');
  d.innerHTML = `<div class="escena"></div><div class="texto"><div class="avance" aria-hidden="true">${'<i></i>'.repeat(ESCENAS.length)}</div>
    <h2 id="intro-t" tabindex="-1"></h2><p></p><p class="pista" role="status"></p><div class="nav"><button class="atras">Atrás</button><button class="muestra">Ver un ejemplo</button><button class="sigue"></button></div></div><button class="saltar">Saltar</button>`;
  document.body.append(d);
  const q = s => d.querySelector(s); let n = 0, resuelto = false, turno = 0;

  function mostrar(i) {
    n = i; const [color, arte, titulo, texto, boton] = ESCENAS[n], yo = ++turno;
    resuelto = false; d.style.setProperty('--fondo', color); q('.escena').innerHTML = `<div class="arte">${arte()}</div>`;
    const t = q('.texto'); t.classList.remove('entra'); void t.offsetWidth; t.classList.add('entra');
    q('h2').textContent = titulo; q('h2+p').textContent = texto; q('.pista').textContent = ''; q('.sigue').textContent = boton;
    const fin = n === ESCENAS.length - 1; q('.atras').hidden = !n || fin; q('.muestra').hidden = !fin || todas.some(f => f.propia); q('.saltar').textContent = n === ESCENAS.length - 1 ? 'Entrar' : 'Saltar';
    d.querySelectorAll('.avance i').forEach((x, k) => x.className = k <= n ? 'ya' : '');
    if (n === 3) {
      const m = q('.demo'), hoja = document.createElement('div');
      hoja.className = 'hoja'; hoja.innerHTML = '<i></i><i></i><i></i><i></i>'; m.append(hoja, $('#maquina svg').cloneNode(true));
      setTimeout(() => { if (yo === turno) m.dataset.cara = 'feliz'; }, quieto ? 0 : 2600);
    }
    q('h2').focus({ preventScroll: true });
  }
  function resolver(gano) {
    resuelto = true; q('[data-fila="4"]').classList.add('hallada'); q('.sigue').textContent = 'Siguiente';
    q('.pista').textContent = (gano ? '¡La encontraste! ' : 'El error está en el total. ') + 'Debía decir $499.800: cobran $50.000 de más.';
  }
  function cerrar() { try { localStorage.introVista = 1; } catch { /* sin memoria: solo se vuelve a mostrar */ } turno++; d.close(); }
  d.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.fila) {
      if (resuelto) return;
      if (b.dataset.fila === '4') return resolver(true);
      b.classList.remove('sana'); void b.offsetWidth; b.classList.add('sana'); q('.pista').textContent = 'Esa línea está bien. Prueba con otra.';
    } else if (b.matches('.sigue')) {
      if (n === 1 && !resuelto) return resolver(false);
      if (n < ESCENAS.length - 1) return mostrar(n + 1);
      cerrar(); $('#hazla').click();
    } else if (b.matches('.muestra')) { cerrar(); probar('06-total-no-cuadra.pdf'); }
    else if (b.matches('.atras')) mostrar(n - 1); else cerrar();
  });
  d.addEventListener('cancel', e => { e.preventDefault(); cerrar(); });
  d.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && n < ESCENAS.length - 1) q('.sigue').click(); if (e.key === 'ArrowLeft' && n) mostrar(n - 1); });
  const abrir = () => { d.showModal(); mostrar(0); };
  $('#que').onclick = abrir;
  let vista; try { vista = localStorage.introVista; } catch { /* navegador sin memoria */ }
  if (!vista) abrir();
})();
