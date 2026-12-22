// Trabajar con facturas propias: corregir, comparar con lo acordado, reclamar y descargar la lista.
const boton = (hacer, icono, texto) => `<button type="button" data-hacer="${hacer}">${ico(icono)}${texto}</button>`;
const herramientas = f => !f.propia || enCurso(f) ? '' : `<div class="herramientas">${f.estado === 'pendiente' ? boton('editar', 'papel', 'Corregir datos') + boton('acordado', 'lupa', f.comparada ? 'Cambiar cotización' : 'Comparar con cotización') : ''}${boton('borrar', 'no', 'Borrar')}</div>`;

/** Cuántos días faltan para pagarla. Los ejemplos tienen fechas viejas: ahí no aplica. */
function plazo(f) {
  const v = f.datos.fecha_vencimiento; if (!f.propia || !v || f.estado === 'rechazada') return '';
  const [a, m, d] = v.split('-'), hoy = new Date().setHours(0, 0, 0, 0), n = Math.round((new Date(a, m - 1, d) - hoy) / 864e5);
  return `<small class="${n < 4 ? 'urge' : ''}">${n < 0 ? `Venció hace ${-n} ${n === -1 ? 'día' : 'días'}` : n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : `Vence en ${n} días`}</small>`;
}

function dibujarRespuesta(f) {
  const c = f.eventos.findLast(e => e.tipo === 'correo');
  return `<form class="proveedor"><h3>Envía el correo desde tu cuenta</h3><p>Aquí no sale ningún mensaje. Ábrelo en tu correo o cópialo.</p>
    <div class="acc"><a class="si" href="mailto:${encodeURIComponent(c.para)}?subject=${encodeURIComponent(c.asunto)}&body=${encodeURIComponent(c.mensaje.replace(/\r?\n/g, '\r\n'))}">Abrir en mi correo</a><button type="button" class="no" data-hacer="copiar">Copiar mensaje</button></div>
    <hr><h3>¿Ya te contestaron?</h3><p>Dame la factura corregida o pega lo que te dijeron.</p>
    <button type="button" class="corregida" data-hacer="corregida">${ico('papel')}Subir factura corregida</button>
    <label for="libre">Lo que te respondieron</label><div class="libre"><textarea id="libre" maxlength="600"></textarea><button class="negro" value="libre">Seguir</button></div></form>`;
}

const CAMPOS = [['proveedor', 'Proveedor', 'text', 160], ['nit', 'NIT o cédula', 'text', 30], ['numero', 'Número', 'text', 40], ['fecha_emision', 'Emitida', 'date'], ['fecha_vencimiento', 'Vence', 'date']];
const VALORES = [['subtotal', 'Subtotal'], ['iva', 'IVA'], ['ajustes', 'Otros cargos o descuentos'], ['total', 'Total']];
const entrada = (n, v, tipo = 'number', max = '', nombre = '') => `<input name="${n}" type="${tipo}" ${tipo === 'number' ? 'step="any" inputmode="decimal"' : ''} ${max ? `maxlength="${max}"` : ''} ${nombre ? `aria-label="${nombre}"` : ''} value="${esc(v)}">`;
function abrirEdicion(f) {
  const d = f.datos;
  $('#editar').innerHTML = `<h2 id="edicion-t">Corrige lo que leí mal</h2><p>Compáralo con <button type="button" class="ver" data-ver>la original</button>. Al guardar, reviso todo otra vez.</p>
    <div class="campos">${CAMPOS.map(([n, t, tipo, max]) => `<label>${t}${entrada(n, d[n], tipo, max)}</label>`).join('')}</div>
    <div class="lineas"><div aria-hidden="true"><span>Detalle</span><span>Cantidad</span><span>Unitario</span><span>Total</span></div>${d.lineas.map(l => `<div class="linea">${entrada('descripcion', l.descripcion, 'text', 200, 'Detalle')}${entrada('cantidad', l.cantidad, 'number', '', 'Cantidad')}${entrada('precio_unitario', l.precio_unitario, 'number', '', 'Unitario')}${entrada('total', l.total, 'number', '', 'Total de la línea')}</div>`).join('')}</div>
    <div class="campos">${VALORES.map(([n, t]) => `<label>${t}${entrada(n, d[n])}</label>`).join('')}</div>
    <div class="acc"><button class="si">Guardar y revisar</button></div>`;
  $('#edicion').showModal();
}
$('#editar').addEventListener('submit', async e => {
  e.preventDefault(); const f = actual(), b = e.submitter; if (!f) return; b.disabled = true;
  const leer = (caja, nombres) => Object.fromEntries(nombres.map(n => { const x = caja.querySelector(`[name=${n}]`); return [n, x.type === 'number' || x.type === 'date' ? (x.value === '' ? null : x.type === 'number' ? +x.value : x.value) : x.value.trim()]; }));
  const [arriba, abajo] = e.target.querySelectorAll('.campos');
  try {
    const r = await pedir(`/api/facturas/${f.id}/datos`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...leer(arriba, CAMPOS.map(c => c[0])), ...leer(abajo, VALORES.map(c => c[0])),
      lineas: [...e.target.querySelectorAll('.linea')].map(l => leer(l, ['descripcion', 'cantidad', 'precio_unitario', 'total'])) }) });
    $('#edicion').close(); retomar(r);
  } catch (x) { $('#edicion').close(); decir(x.message); } finally { b.disabled = false; }
});

function retomar(f, previos = 0) { todas[todas.findIndex(x => x.id === f.id)] = f; sel = f.id; if (filtro) filtro = f.estado; pintar(); mirar('#caso'); seguir(f.id, previos); }

let adjunto; // qué se espera del archivo que se está eligiendo
$('#arch2').onchange = async e => {
  const a = e.target.files[0], { id, como } = adjunto; e.target.value = ''; if (!a || ocupado) return;
  ocupado = true; $('#maquina').dataset.cara = 'lee'; decir(como === 'acordado' ? 'Leyendo lo acordado' : 'Leyendo la factura corregida', true);
  try { const r = await pedir(`/api/facturas/${id}/adjunto?como=${como}`, { method: 'POST', headers: { 'content-type': a.type }, body: a }); decir('Listo, la reviso otra vez'); ocupado = false; retomar(r); await cargar(); }
  catch (x) { decir(x.message); pintarMaquina(); if (x.tope) await cargar().then(() => cupo && abrirCupo(), () => {}); } finally { ocupado = false; }
};

document.addEventListener('click', async e => {
  const que = e.target.closest('[data-hacer]')?.dataset.hacer, f = actual(); if (!que || !f) return;
  if (que === 'editar') abrirEdicion(f);
  else if (que === 'acordado' || que === 'corregida') { if (cupo) return abrirCupo(); adjunto = { id: f.id, como: que }; $('#arch2').click(); }
  else if (que === 'copiar') { const c = f.eventos.findLast(x => x.tipo === 'correo'); try { await navigator.clipboard.writeText(`${c.asunto}\n\n${c.mensaje}`); decir('Mensaje copiado'); } catch { decir('Tu navegador no dejó copiar. Ábrelo en tu correo.'); } }
  else if (que === 'borrar' && confirm('¿Borrar esta factura y su archivo? No se puede deshacer.')) {
    try { await pedir('/api/facturas/' + f.id, { method: 'DELETE' }); siguiendo.delete(f.id); sel = null; await cargar(); decir('Factura borrada'); } catch (x) { decir(x.message); }
  }
});

$('#bajar').onclick = () => {
  const ESTADO = { pendiente: 'Por decidir', esperando: 'Esperando respuesta', aprobada: 'Para pagar', rechazada: 'No pagar' };
  const celda = v => { const t = typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&"); return `"${t.replaceAll('"', '""')}"`; }; // un texto que empieza por = se ejecutaría como fórmula
  const filas = todas.filter(f => f.propia).map(({ datos: d, ...f }) => [d.proveedor, d.nit, d.numero, d.fecha_emision, d.fecha_vencimiento, d.moneda || 'COP', d.subtotal, d.iva, d.ajustes, d.total, ESTADO[f.estado], f.alertas.join(' ')]);
  const csv = '\ufeff' + [['Proveedor', 'NIT o cédula', 'Número', 'Emitida', 'Vence', 'Moneda', 'Subtotal', 'IVA', 'Ajustes', 'Total', 'Estado', 'Alertas'], ...filas].map(f => f.map(celda).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'mis-facturas.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#hazla').onclick = () => cupo ? abrirCupo() : $('#taller').showModal();
document.querySelectorAll('dialog .cerrar').forEach(b => b.onclick = () => b.closest('dialog').close());
