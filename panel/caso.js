// El caso: lo que el agente averigua paso a paso, tu decisión y la respuesta del proveedor.
const USOS = { revisar_cuentas: 'calc', consultar_proveedor: 'tienda', buscar_orden: 'lupa', ver_historial: 'todas', leer_correccion: 'papel' };
const PLANES = { programar_pago: ['Puedes pagarla', 'pagar', 'Sí, la voy a pagar'], escribir_proveedor: ['Reclámale al proveedor', 'escribir', 'Dejar listo el correo'],
  rechazar: ['No la pagues', 'rechazar', 'Rechazarla'], pasar_a_persona: ['Mírala tú antes de decidir'] };
const ETAPAS = [['lupa', 'La reviso'], ['i', 'Tú decides'], ['rayo', 'Queda listo'], ['carta', 'Responden']];
const vistos = {}, siguiendo = new Map();
const ejecuta = f => ['decision', 'correo', 'n8n'].includes(f.eventos[(vistos[f.id] ?? 0) - 1]?.tipo); // ya decidiste: ahora le toca a n8n
const enCurso = f => !!f.trabajando || (vistos[f.id] ?? 0) < f.eventos.length;

const renglon = (icono, titulo, texto, clase, nueva) => `<li class="paso ${clase} ${nueva ? 'nueva' : ''}"><span class="nodo">${ico(icono)}</span><div><b>${esc(titulo)}</b>${texto ? `<p>${esc(texto)}</p>` : ''}</div></li>`;
function dibujarEvento(e, nueva, ultimoPlan) {
  if (e.tipo === 'leida') return renglon('papel', 'Leí la factura', e.texto + '.', '', nueva);
  if (e.tipo === 'trampa') return renglon('ojo', 'Trae un texto que intenta darme órdenes. No le hago caso', e.texto, 'alerta', nueva);
  if (e.tipo === 'paso') return renglon(USOS[e.herramienta] || 'lupa', e.porque, e.texto, e.bien ? 'bien' : 'alerta', nueva);
  if (e.tipo === 'plan') return ultimoPlan ? '' : renglon('foco', PLANES[e.accion][0], e.texto, '', nueva);
  if (e.tipo === 'editada') return renglon('papel', 'Corregiste los datos', 'Reviso todo otra vez.', 'tuyo', nueva);
  if (e.tipo === 'orden') return renglon('papel', 'Me diste lo acordado', `Un total de ${plata(e.acordado.total, e.acordado.moneda)}. Lo comparo con lo que cobran.`, 'tuyo', nueva);
  if (e.tipo === 'correo') return renglon('carta', 'Dejaste listo el correo', e.asunto + (e.para ? `. Para ${e.para}` : ''), 'tuyo', nueva);
  if (e.tipo === 'decision') return renglon('si', e.decision === 'pagar' ? 'Decidiste pagarla' : 'Decidiste no pagarla', e.texto, 'tuyo', nueva);
  if (e.tipo === 'respuesta') return `<li class="paso ajena ${nueva ? 'nueva' : ''}"><span class="nodo">${ico('tienda')}</span><div><b>Contestó el proveedor</b><blockquote>${esc(e.texto)}</blockquote>${e.adjunto ? `<span class="adjunto">${ico('papel')}Factura corregida</span>` : ''}</div></li>`;
  return `<li class="paso n8n ${nueva ? 'nueva' : ''}"><span class="nodo">${ico('rayo')}</span><div><b>${e.local ? 'Automático' : 'Automático, con n8n'}</b><p>${esc(e.texto)}</p></div></li>`;
}

function dibujarDecision(f) {
  const p = f.plan || { accion: 'pasar_a_persona', motivo: 'No alcancé a terminar. Mira la factura y decide.' }, [titulo, si, boton] = PLANES[p.accion], c = p.correo;
  const otros = [['rechazar', 'Rechazar'], ['pagar', si ? 'Pagar de todos modos' : 'Pagar']].filter(o => o[0] !== si);
  return `<form class="decidir"><h3>${titulo}</h3><p>${esc(p.motivo)}</p>
    ${c ? `<div class="carta">${f.propia ? `<label for="para">Correo del proveedor</label><input id="para" type="email" maxlength="200" placeholder="Escríbelo si lo sabes" value="${esc(c.para)}">` : `<p><span>Para</span>${esc(c.para)}</p>`}<p><span>Asunto</span>${esc(c.asunto)}</p><label for="correo">Puedes cambiar el mensaje</label><textarea id="correo" maxlength="1500">${esc(c.mensaje)}</textarea></div>` : ''}
    <label class="nota" for="nota">Nota <small>${si ? 'solo si decides otra cosa' : 'cuéntame por qué'}</small></label><textarea id="nota" maxlength="500"></textarea>
    <div class="acc">${otros.map(o => `<button class="no" value="${o[0]}">${o[1]}</button>`).join('')}${si ? `<button class="si" value="${si}">${boton}</button>` : ''}</div></form>`;
}
const dibujarProveedor = () => `<form class="proveedor"><h3>¿Qué responde el proveedor?</h3><p>Como es un ejemplo, la respuesta la eliges tú. Con tus facturas, aquí me cuentas lo que te contestaron.</p>
  <div class="opciones"><button value="corrige">${ico('si')}<span><b>Corrige el error</b>y manda otra factura</span></button><button value="insiste">${ico('no')}<span><b>Dice que está bien</b>y pide que la paguen</span></button></div>
  <label for="libre">O escribe otra respuesta</label><div class="libre"><textarea id="libre" maxlength="600"></textarea><button class="negro" value="libre">Responder</button></div></form>`;

function pintarCaso(f, nueva) {
  const n = vistos[f.id] ?? 0, ev = f.eventos.slice(0, n), curso = enCurso(f), ult = f.eventos.length - 1, d = f.datos;
  const etapa = curso ? (ejecuta(f) ? 2 : 0) : { pendiente: 1, esperando: 3 }[f.estado] ?? 2, cerrada = !curso && ['aprobada', 'rechazada'].includes(f.estado);
  let caso = $('#caso');
  if (!caso || caso.dataset.de !== String(f.id)) { $('#ticket').innerHTML = '<article id="caso" class="caso"></article><div id="factura"></div>'; caso = $('#caso'); caso.dataset.de = f.id; }
  caso.innerHTML = `<div class="cab"><div><h2>${esc(d.proveedor || 'Proveedor sin leer')}</h2><p class="${d.numero ? '' : 'mal'}">${d.numero ? 'Factura ' + esc(d.numero) : 'Sin número de factura'}${f.propia ? '' : ' (ejemplo)'}</p></div><p class="num-g num">${plata(d.total, d.moneda)}</p></div>
    <ol class="ruta" aria-label="Etapa del caso">${ETAPAS.slice(0, f.rondas || f.plan?.accion === 'escribir_proveedor' ? 4 : 3).map(([i, t], k) => `<li class="${k < etapa || cerrada && k < 3 ? 'ya' : k === etapa ? 'aqui' : ''}" ${k === etapa ? 'aria-current="step"' : ''}><span>${ico(i)}</span>${t}</li>`).join('')}</ol>
    <ul class="hilo">${ev.map((e, i) => dibujarEvento(e, nueva && i === n - 1, i === ult && e.tipo === 'plan' && !curso)).join('')}${curso ? `<li class="paso pensando"><span class="nodo"><i></i><i></i><i></i></span><div><b>${ejecuta(f) ? 'Dejando todo listo' : 'Revisando'}</b></div></li>` : ''}</ul>
    ${curso ? '' : f.estado === 'pendiente' ? dibujarDecision(f) : f.estado === 'esperando' ? (f.propia ? dibujarRespuesta(f) : dibujarProveedor()) : `<div class="sello ${f.estado} ${nueva ? 'nuevo' : ''}">${f.estado.toUpperCase()}</div>`}`;
  if (nueva) acercar('.hilo .nueva:last-of-type, .hilo .pensando');
}

/** Sigue el caso hasta que no falte nada. Los pasos se muestran de a uno para que se puedan leer. */
async function seguir(id, previos = 0, faltan = 0) {
  const yo = Symbol(), sigo = () => siguiendo.get(id) === yo; siguiendo.set(id, yo); // el seguimiento nuevo reemplaza al anterior
  const limite = Date.now() + 9000; let fallos = 0;
  try {
    for (;;) {
      let f; try { f = await pedir('/api/facturas/' + id); fallos = 0; } catch (e) { if (!todas.some(x => x.id === id)) return; if (++fallos > 3) throw e; await espera(1200); continue; }
      const k = todas.findIndex(x => x.id === id); if (k < 0 || !sigo()) return; todas[k] = f;
      while ((vistos[id] ?? 0) < f.eventos.length) {
        vistos[id] = (vistos[id] ?? 0) + 1;
        if (sel === id) { pintarCaso(f, true); pintarMaquina(); }
        await espera(quieto ? 150 : 1150);
        if (!sigo() || !todas.some(x => x.id === id)) return;
      }
      const n8n = f.eventos.filter(e => e.tipo === 'n8n').slice(previos);
      if (!f.trabajando && (n8n.length >= faltan || n8n.at(-1)?.local || Date.now() > limite)) break;
      await espera(500);
    }
  } catch (e) { decir(e.message); } finally { if (sigo()) siguiendo.delete(id); }
  pintar(); if (sel === id) acercar('.decidir, .proveedor, .caso .sello');
}
function acercar(q) { const x = [...document.querySelectorAll(q)].at(-1); if (x) x.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'nearest' }); }

document.addEventListener('submit', async e => {
  if (!e.target.matches('.decidir,.proveedor')) return; e.preventDefault();
  const f = actual(), valor = e.submitter?.value; if (!f) return;
  const decide = e.target.matches('.decidir'), bs = e.target.querySelectorAll('button'); bs.forEach(b => b.disabled = true);
  try {
    const r = await pedir(`/api/facturas/${f.id}/${decide ? 'decision' : 'respuesta'}`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(decide ? { decision: valor, nota: $('#nota').value, mensaje: $('#correo')?.value, para: $('#para')?.value } : { clase: valor, texto: $('#libre').value }) });
    const previos = r.eventos.filter(x => x.tipo === 'n8n').length;
    todas[todas.findIndex(x => x.id === f.id)] = r; if (filtro) filtro = r.estado; pintar(); mirar('#caso');
    seguir(f.id, previos, !decide ? 0 : valor === 'escribir' ? 1 : 2);
  } catch (x) {
    decir(x.message); bs.forEach(b => b.disabled = false);
    const c = decide && /nota/.test(x.message) ? $('#nota') : !decide ? $('#libre') : null;
    if (c) { c.classList.remove('falta'); void c.offsetWidth; c.classList.add('falta'); c.focus(); }
  }
});
