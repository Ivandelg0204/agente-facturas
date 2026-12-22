// Cuando no quedan lecturas: la herramienta funciona, solo se acabó el cupo. Que nadie crea que está dañada.
const hora = iso => { const d = new Date(+new Date(iso) + 6e4), hoy = d.toDateString() === new Date().toDateString(); return `${hoy ? 'hoy' : 'mañana'} a las ${d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}`; };
const GASTA = 'El agente funciona bien. Leer una factura gasta tokens de IA, y ';
const textoCupo = () => ({
  visitante: ['Ya usaste tus facturas de hoy', `${GASTA}por eso cada persona puede subir ${tope} al día.`, `Vuelve ${hora(cupo.vuelve)}`],
  conexion: ['Se completó el cupo de tu red', `${GASTA}por eso hay un límite diario. Otras personas ya lo usaron desde tu misma conexión.`, `Vuelve ${hora(cupo.vuelve)}`],
  dia: ['Se acabaron los tokens de hoy', `${GASTA}los de hoy ya se usaron.`, 'Vuelve mañana y sube la tuya'],
  mes: ['Se acabaron los tokens del mes', `${GASTA}los de este mes ya se usaron.`, 'Vuelve en unos días'],
  saldo: ['Se acabaron los tokens', `${GASTA}toca recargarlos.`, 'Vuelve más tarde'],
  pausa: ['La lectura está en pausa', 'El agente funciona, pero ahora no está conectado a la IA que lee las facturas.', 'Vuelve más tarde'],
})[cupo.motivo];

function pintarAviso(restantes) {
  const a = $('#aviso'), ultimo = !cupo && restantes === 1;
  a.textContent = cupo ? textoCupo()[0] : ultimo ? 'Te queda 1 factura hoy' : `Hoy puedes subir ${restantes} más`;
  a.disabled = !cupo; a.classList.toggle('poco', !!cupo || ultimo);
}

function abrirCupo() {
  const d = $('#sincupo'), [titulo, texto, vuelve] = textoCupo(), conEjemplo = !todas.some(f => f.propia) && siguienteEjemplo();
  document.querySelectorAll('dialog[open]').forEach(x => x.close());
  d.querySelector('.hoja-cupo').innerHTML = `<div class="siesta" aria-hidden="true"><div class="maquina" data-cara="duerme"></div><i>z</i><i>z</i><i>z</i></div>
    <h2 id="sincupo-t">${titulo}</h2>${cupo.motivo === 'visitante' ? `<p class="fichas" aria-hidden="true">${'<i></i>'.repeat(tope)}</p>` : ''}<p>${texto}</p>
    <p class="vuelve">${ico('reloj')}${vuelve}</p>${conEjemplo ? '<p>Mientras tanto, los ejemplos siguen abiertos y no gastan tokens.</p>' : ''}
    <div class="acc"><a class="no" href="mailto:ivandelg024@gmail.com?subject=${encodeURIComponent('Agente de facturas: ' + titulo.toLowerCase())}">Avisarle a Iván</a><button type="button" class="si">${conEjemplo ? 'Ver un ejemplo' : 'Entendido'}</button></div>`;
  d.querySelector('.maquina').append($('#maquina svg').cloneNode(true));
  d.querySelector('.si').onclick = () => { d.close(); if (conEjemplo) probar(conEjemplo); };
  d.showModal(); d.querySelector('.si').focus();
}

$('#aviso').onclick = abrirCupo;
$('#arch').onclick = e => { if (cupo) { e.preventDefault(); abrirCupo(); } };
