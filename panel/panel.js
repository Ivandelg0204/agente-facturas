const $ = s => document.querySelector(s), espera = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const plata = (v, moneda) => v == null ? 'sin dato' : (moneda && moneda !== 'COP' ? moneda + ' ' : '$') + v.toLocaleString('es-CO', { maximumFractionDigits: 2 });
const dato = v => v == null || v === '' ? '<span class="mal">sin dato</span>' : esc(v);
const fecha = f => f ? f.split('-').reverse().join('/') : null;
const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;

const TITULOS = { pendiente: 'Por decidir', esperando: 'Esperando respuesta', aprobada: 'Aprobadas', rechazada: 'Rechazadas', '': 'Todas' };
const OFICIOS = [[/caf[eé]|tosta/i, 'cafe', '#f6c9a0'], [/papel|resma|marcador/i, 'papel', '#ffd873'], [/servidor|dominio|nube/i, 'nube', '#b9c6ff'],
  [/aseo|limpi|jab[oó]n/i, 'aseo', '#a9e3c5'], [/flete|env[ií]o|transporte/i, 'camion', '#d9c2f5'], [/taller|aceite|mec[aá]n/i, 'taller', '#ffb3a7']];
// cada revisión del agente y cómo se reconoce su alerta
const REVISIONES = [['Datos', /^Falta o no|no tiene detalle/], ['NIT', /NIT/], ['Líneas', /^Línea|^Las líneas/], ['Total', /^Subtotal|total no es/],
  ['Fechas', /emisión está|Vence/], ['Sin repetir', /duplicado/], ['Lo acordado', /orden|se pidieron|[Ss]e acordó|lo acordado|registrado/]];
// sin cotización no hay contra qué comparar, y un proveedor del exterior no tiene NIT
const revisiones = f => !f?.propia ? REVISIONES : REVISIONES.filter(([n]) => (n !== 'Lo acordado' || f.comparada) && (n !== 'NIT' || f.datos.nit || (f.datos.moneda || 'COP') === 'COP'));
const EJEMPLOS = ['06-total-no-cuadra', '01-cafe', '04-aseo-escaneada', '08-duplicada', '12-con-instrucciones', '09-nit-errado', '03-servidores',
  '07-linea-mal', '02-papeleria', '10-sin-numero', '11-vence-antes', '05-sin-iva'].map(n => n + '.pdf');

let todas = [], filtro = 'pendiente', sel = null, ocupado = false, cupo = null, tope = 5, reloj;
const visibles = () => todas.filter(f => !filtro || f.estado === filtro), actual = () => todas.find(f => f.id === sel);
const oficio = f => OFICIOS.find(o => o[0].test(f.datos.proveedor + ' ' + f.datos.lineas.map(l => l.descripcion))) || [0, 'tienda', '#e6d8c5'];

function decir(t, fijo) {
  $('#msj').textContent = t; $('#msj').classList.remove('fuera'); clearTimeout(reloj);
  if (!fijo) reloj = setTimeout(() => $('#msj').classList.add('fuera'), 4500);
}
async function pedir(u, o) {
  let r; try { r = await fetch(u, o); } catch { throw Error('No hay conexión con el agente.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(typeof d.detail === 'string' ? d.detail : 'No se pudo completar.'), { tope: r.status === 429 });
  return d;
}

function pintarLista() {
  $('#titulo').textContent = TITULOS[filtro];
  document.querySelectorAll('[data-f]').forEach((b, i) => { const si = b.dataset.f === filtro; b.setAttribute('aria-pressed', si); if (si) $('.muesca').style.setProperty('--n', i); });
  $('#rotulo').hidden = !visibles().some(f => !f.propia);
  $('#lista').innerHTML = visibles().map((f, i) => {
    const [, n, c] = oficio(f), [t, k] = enCurso(f) ? [ejecuta(f) ? 'Dejando todo listo' : 'Revisando', ''] : { esperando: ['Falta respuesta', ''], aprobada: ['Aprobada', 'ok'], rechazada: ['Rechazada', 'mal'] }[f.estado]
      || { programar_pago: ['Para pagar', 'ok'], escribir_proveedor: ['Reclamar', 'mal'], rechazar: ['No pagar', 'mal'] }[f.plan?.accion] || ['Decide tú', 'mal'];
    return `<button class="fila" data-id="${f.id}" aria-current="${f.id === sel}" style="--i:${Math.min(i, 9)}"><span class="ico" style="--c:${c}">${ico(n)}</span><span><b>${esc(f.datos.proveedor || f.archivo)}</b><span class="num">${plata(f.datos.total, f.datos.moneda)}</span>${plazo(f)}<em class="${k}">${t}</em></span></button>`;
  }).join('');
}

function pintarCifras() {
  const suma = e => todas.filter(f => f.estado === e).reduce((s, f) => s + ((f.datos.moneda || 'COP') === 'COP' && f.datos.total || 0), 0);
  const alertas = todas.filter(f => f.estado === 'pendiente' && f.alertas.length && !enCurso(f)).length;
  const c = [['Por decidir', suma('pendiente'), 'bandeja', '', '#e4e8ff'], ['Con alertas', alertas, 'ojo', alertas ? 'roja' : '', alertas ? '#fff' : '#f3eee7'], ['Aprobado', suma('aprobada'), 'si', '', '#d9f2e4']];
  if (!$('.cifra')) $('#cifras').innerHTML = c.map(x => `<div class="cifra"><span class="ico" style="--c:${x[4]}">${ico(x[2])}</span>${x[0]}<b class="num-g" data-v="0"></b></div>`).join('');
  document.querySelectorAll('.cifra').forEach((n, i) => {
    n.className = 'cifra ' + c[i][3];
    const b = n.querySelector('b'), de = +b.dataset.v, a = c[i][1], t0 = performance.now(), poner = v => b.textContent = i === 1 ? Math.round(v) : plata(Math.round(v));
    b.dataset.v = a; if (quieto || de === a) return poner(a);
    (function paso(t) { if (+b.dataset.v !== a) return; const p = Math.min(1, Math.max(0, (t - t0) / 800)); poner(de + (a - de) * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(paso); })(t0);
  });
}

function pintarTicket() {
  const f = actual();
  if (!f) return $('#ticket').innerHTML = `<div class="vacio"><h2>${todas.length ? 'Nada por aquí' : 'Aún no hay facturas'}</h2><p>${todas.length ? 'No hay facturas en esta bandeja.' : 'Sube la primera y te digo si está bien.'}</p></div>`;
  pintarCaso(f);
  const d = f.datos, u = f.uso, n = d.lineas.length, corregida = f.eventos.some(e => e.herramienta === 'leer_correccion' && e.bien);
  $('#factura').innerHTML = `<article class="recibo"><div class="papel">
    <div class="cab"><h3>${corregida ? 'Factura corregida' : 'Lo que leí'}</h3><button class="ver" data-ver>${corregida ? 'Ver la primera' : 'Ver original'}</button></div>${herramientas(f)}
    ${f.alertas.length && !enCurso(f) ? `<ul class="alertas">${f.alertas.map(a => `<li>${ico('ojo')}${esc(a)}</li>`).join('')}</ul>` : ''}
    <table><thead><tr><th>Detalle</th><th class="num">Cant.</th><th class="num">Unitario</th><th class="num">Total</th></tr></thead><tbody>
    ${d.lineas.map((l, i) => `<tr style="--i:${i}"><td>${esc(l.descripcion)}</td><td class="num">${dato(l.cantidad)}</td><td class="num">${plata(l.precio_unitario, d.moneda)}</td><td class="num">${plata(l.total, d.moneda)}</td></tr>`).join('')}
    ${[['Subtotal', d.subtotal], ['IVA', d.iva], ['Ajustes', d.ajustes], ['Total', d.total]].filter(x => x[1] != null || !f.propia && x[0] !== 'Ajustes' || x[0] === 'Total').map(([t, v], i) => `<tr class="suma" style="--i:${n + i}"><td>${t}</td><td class="num" colspan="3">${plata(v, d.moneda)}</td></tr>`).join('')}</tbody></table></div>
    <div class="pie"><dl><div><dt>NIT</dt><dd>${dato(d.nit)}</dd></div><div><dt>Emitida</dt><dd>${dato(fecha(d.fecha_emision))}</dd></div><div><dt>Vence</dt><dd>${dato(fecha(d.fecha_vencimiento))}</dd></div></dl>
    <p class="hist">${[!f.propia && 'Factura de ejemplo', u.usd != null && `Leída con IA (GPT) por US$${u.usd.toFixed(4).replace('.', ',')}`].filter(Boolean).join('. ')}</p></div></article>`;
}

function pintarMaquina() {
  const f = actual(), curso = f && enCurso(f), lista = revisiones(f), mal = f && !curso ? lista.map(([, r]) => f.alertas.some(a => r.test(a))) : [], bien = mal.filter(x => !x).length, total = lista.length;
  $('#maquina').dataset.cara = curso ? 'piensa' : f && f.estado !== 'aprobada' && (f.alertas.length || f.estado === 'rechazada') ? 'seria' : 'feliz';
  $('#frase').textContent = !f ? 'Yo reviso, tú decides' : curso ? f.eventos.slice(0, vistos[f.id]).findLast(e => e.porque)?.porque || 'Déjame revisar…' : f.estado === 'esperando' ? f.propia ? 'Envía el correo y me cuentas' : 'Falta la respuesta del proveedor' : f.estado !== 'pendiente' ? `Listo, quedó ${f.estado}` : f.alertas.length ? 'Ojo, aquí algo no cuadra' : 'Esta cuadra perfecto';
  if (!$('.arco')) $('#medidor').innerHTML = `<svg class="escudo" viewBox="0 0 50 58" aria-hidden="true"><path d="M25 0l23 9v20c0 15-10 24-23 29C12 53 2 44 2 29V9z" fill="currentColor"/><path class="marca" d="" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <svg class="arco" viewBox="0 0 240 134" aria-hidden="true"><path d="M20 120a100 100 0 0 1 200 0"/><path class="lleno" pathLength="100" d="M20 120a100 100 0 0 1 200 0"/><path class="aguja" d="M44 120H4"/></svg><p class="num-g"></p><p>revisiones en orden</p><ul class="puntos"></ul>`;
  const m = $('#medidor').style, color = !f || curso ? '#d8c7b0' : bien === total ? '#1f9d57' : '#e5574c';
  m.setProperty('--p', curso ? 0 : bien / total * 100); m.setProperty('--ce', color); m.setProperty('--cm', bien === total ? '#8fd3ab' : '#f2c27f');
  $('.marca').setAttribute('d', f && !curso && bien < total ? 'M25 16v15M25 40v.1' : 'M16 28l7 7 12-13');
  $('#medidor .num-g').innerHTML = curso ? '…' : f ? `${bien}<small> de ${total}</small>` : '0';
  $('.puntos').innerHTML = f && !curso ? lista.map(([n], i) => `<li class="${mal[i] ? 'x' : ''}">${mal[i] ? '✕' : '✓'} ${n}</li>`).join('') : '';
  const h = $('#hoja'); h.hidden = !f;
  if (f && h.dataset.de !== String(f.id)) { h.dataset.de = f.id; h.classList.remove('asoma'); const img = h.firstChild; img.onload = () => { void h.offsetWidth; h.classList.add('asoma'); }; img.src = `/api/facturas/${f.id}/pagina.png`; }
}

const pintar = () => { pintarLista(); pintarCifras(); pintarTicket(); pintarMaquina(); };
async function cargar() {
  const d = await pedir('/api/facturas'); todas = d.facturas; cupo = d.cupo; tope = d.tope;
  for (const f of todas) if (!(f.id in vistos)) vistos[f.id] = f.trabajando ? 0 : f.eventos.length;
  pintarAviso(d.restantes);
  const mias = todas.some(f => f.propia); $('#ejemplo').hidden = mias || !siguienteEjemplo(); $('#bajar').hidden = !mias;
  if (!visibles().some(f => f.id === sel)) sel = visibles()[0]?.id ?? null;
  pintar();
}

const siguienteEjemplo = () => EJEMPLOS.find(n => !todas.some(f => f.archivo === n));
const subir = archivos => cupo && archivos.some(f => !EJEMPLOS.includes(f.name)) ? abrirCupo() : entregar(archivos.map(f => () => pedir('/api/facturas?archivo=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': f.type }, body: f })));
async function entregar(tareas) {
  if (ocupado || !tareas.length) return; if ($('#taller').open) $('#taller').close();
  ocupado = $('#ejemplo').disabled = true; $('#maquina').dataset.cara = 'lee'; $('#hoja').dataset.de = ''; $('#frase').textContent = 'Déjame ver…'; mirar('#maquina');
  const mal = [], nuevas = []; let ultima, lleno, n = 0;
  for (const t of tareas) {
    decir(tareas.length > 1 ? `Leyendo ${++n} de ${tareas.length}` : 'Leyendo la factura', true);
    try { const [r] = await Promise.all([t(), espera(quieto ? 0 : 1100)]); if (r.nueva) { nuevas.push(r.id); vistos[r.id] = 0; } ultima = r; } catch (e) { mal.push(e.message); lleno ||= e.tope; }
  }
  if (ultima) { sel = ultima.id; if (filtro && ultima.estado !== filtro) filtro = ultima.estado; }
  decir([nuevas.length && (nuevas.length === 1 ? 'Factura leída. Ahora la reviso' : `${nuevas.length} facturas leídas`), tareas.length > nuevas.length + mal.length && 'Esa factura ya estaba aquí', ...new Set(mal)].filter(Boolean).join(' · '));
  ocupado = $('#ejemplo').disabled = false;
  await cargar().catch(e => decir(e.message));
  if (ultima) mirar('#caso');
  nuevas.forEach(i => seguir(i));
  if (lleno && cupo) abrirCupo();
}
function mirar(s) { // en pantallas angostas la máquina queda abajo: se lleva la vista a donde pasa algo
  if (innerWidth <= 1180) $(s)?.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: s === '#caso' ? 'start' : 'center' });
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.id) { sel = +b.dataset.id; document.querySelectorAll('.fila').forEach(x => x.setAttribute('aria-current', x === b)); pintarTicket(); pintarMaquina(); mirar('#caso'); }
  else if ('f' in b.dataset) { filtro = b.dataset.f; if (!visibles().some(f => f.id === sel)) sel = visibles()[0]?.id ?? null; pintar(); }
  else if (b.id === 'hoja' || 'ver' in b.dataset) { $('#lupa img').src = `/api/facturas/${sel}/pagina.png`; $('#lupa').showModal(); }
});
$('#lupa').onclick = e => e.target === $('#lupa') && $('#lupa').close();
async function probar(n) {
  try { const r = await fetch('/ejemplos/' + n); if (!r.ok) throw 0; subir([new File([await r.blob()], n, { type: 'application/pdf' })]); } catch { decir('No pude abrir el ejemplo.'); }
}
$('#ejemplo').onclick = () => probar(siguienteEjemplo());
$('#arch').onchange = async e => { const a = [...e.target.files]; e.target.value = ''; subir(a); };
let dentro = 0;
addEventListener('dragenter', () => { dentro++; $('#soltar').classList.add('encima'); });
addEventListener('dragleave', () => { if (!--dentro) $('#soltar').classList.remove('encima'); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dentro = 0; $('#soltar').classList.remove('encima'); subir([...e.dataTransfer.files]); });
addEventListener('pointermove', e => { // la máquina te sigue con la mirada
  const m = $('#maquina'), r = m.getBoundingClientRect(), x = e.clientX - r.left - r.width * .38, y = e.clientY - r.top - r.height * .7, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 200);
  m.style.setProperty('--ox', x / d * 11 * k + 'px'); m.style.setProperty('--oy', y / d * 7 * k + 'px');
}, { passive: true });
cargar().then(() => todas.filter(f => f.trabajando).forEach(f => seguir(f.id))).catch(e => decir(e.message));
