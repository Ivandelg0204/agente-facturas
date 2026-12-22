# Agente de cuentas por pagar

Recibe facturas en PDF o foto, investiga cada una, propone qué hacer y persigue el caso hasta cerrarlo.
Trae ejemplos con empresas, NIT y valores inventados, y también funciona con tus facturas. En ningún caso envía correos ni mueve dinero.

```
PDF → GPT lee → el agente investiga con sus herramientas → propone un plan
                    ↑                                        ↓
     el proveedor contesta ← n8n ejecuta y espera ← una persona decide
```

## Qué lo hace un agente
GPT recibe una meta y seis herramientas (`investigador.py`): revisar cuentas, consultar el proveedor, comparar con la orden de compra,
ver el historial, leer una corrección y proponer un plan. Él elige cuál usar, mira el resultado y decide el siguiente paso, hasta 9 por vuelta.
Si el proveedor contesta, retoma el caso con esa respuesta.

## Con tus facturas
En «Usar mis facturas» subes PDF o fotos. Los ejemplos se quitan solos y el agente cambia de reglas:
- **Un proveedor nuevo no bloquea.** Avisa que es la primera vez; después recuerda cuáles ya aprobaste.
- **Lo acordado lo pones tú.** Adjuntas la cotización u orden y compara cantidades, precios y total.
- **Acepta lo que pasa en la vida real:** cuentas de cobro sin IVA, cédula, descuentos, retenciones y otras monedas.
- **Lo que leyó mal se corrige** en pantalla y se vuelve a revisar.
- **El reclamo lo envías tú,** desde tu correo. Cuando contesten, subes la factura corregida o pegas la respuesta.
- **La lista se descarga** para Excel.

GPT (OpenAI) recibe el archivo. A n8n solo le llega la decisión y la fecha de vencimiento, sin nombres ni valores.

## Decisiones
- **Las cuentas las hace código fijo.** GPT elige qué mirar; las sumas, el NIT, las fechas y los duplicados se calculan sin IA.
- **No puede proponer un pago con errores.** `proponer_plan` lo impide aunque GPT insista.
- **Nada sale sin una persona.** El agente no puede enviar, pagar ni rechazar; tampoco elige la dirección del correo.
- **Un mensaje no cambia un valor.** Solo una factura corregida, que se vuelve a revisar desde cero.
- **Dos visitantes a la vez tumbaban el servidor.** pdfium, que abre los PDF, no admite dos usos al tiempo. Ahora pasan de a uno y una prueba con seis a la vez lo comprueba.
- **Los PDF y las respuestas pueden traer órdenes escondidas.** Se tratan como información; el ejemplo 12 y las pruebas lo comprueban.
- **Si algo falla, decide una persona.** Todo caso termina con una propuesta, también cuando GPT se cae.

## Usarlo
```bash
uv sync
LECTURA=simulada uv run python servidor.py   # http://localhost:8796, sin gastar
uv run python -m unittest                    # pruebas, sin gastar
```
Con IA real (gasta API): crea `.env` con `OPENAI_API_KEY=tu_clave`. Git lo ignora.
```bash
./encender.sh                               # n8n y la demo, con IA real
uv run --env-file .env python evaluar.py    # mide lectura, propuestas y costo con 12 facturas
```
En modo simulado un guion fijo elige los pasos; las herramientas y las reglas son las mismas.

## n8n
`n8n/flujo.json` recibe la decisión, programa el pago o envía el correo, **espera hasta 3 días** la respuesta y despierta al agente.
Cada caso usa una llave de un solo uso, así que llamar al flujo sin ella no hace nada.
```bash
mkdir -p ~/n8n-demo && cd ~/n8n-demo && npm init -y && npm install n8n@2.50.17   # una vez
n8n/encender.sh import:workflow --input=n8n/flujo.json                           # una vez
n8n/encender.sh publish:workflow --id=facturasAgente01                           # una vez
n8n/encender.sh                                                                  # http://127.0.0.1:5680
N8N_URL=http://127.0.0.1:5680 LECTURA=simulada uv run python servidor.py
```
La instalación pesa unos 2 GB y tarda. Si se queda compilando `kafka-javascript`, esta demo no lo usa.
Si n8n está apagado, el recorrido sigue y la pantalla lo dice.

## Resultados medidos
GPT real (`gpt-6-luna`), 22 de diciembre de 2026, 12 facturas inventadas, dos corridas seguidas:

| Qué | Resultado |
|---|---|
| Campos bien leídos | 240 de 240 |
| Lecturas donde supo si había una orden escondida (1 de las 12 facturas la trae) | 24 de 24 |
| Propuestas iguales a la esperada | 24 de 24 |
| Costo por factura, leer e investigar | US$0,0007 |

**Un error real:** en la primera medición GPT leyó mal las 24 fechas. Pedirle AAAA-MM-DD cuando el papel dice DD/MM/AAAA convertía
«03/11/2026» en el año 311. Ahora entrega día, mes y año por separado y el código arma la fecha. La lectura pasó de 80 % a 100 %.
Las instrucciones se ajustaron con estas mismas 12 facturas, así que falta medir con otras nuevas.

## Topes de gasto
| Tope | Valor | Se cambia con |
|---|---|---|
| Lecturas por navegador, cada 24 h | 5 | `TOPE_SESION` |
| Lecturas por conexión, cada 24 h | 10 | `TOPE_IP` |
| Investigaciones | 4 por cada lectura permitida | `TOPE_AGENTE` en el código |
| Dinero entre todos, cada 24 h | US$0,50 | `TOPE_USD_DIA` |
| Dinero entre todos, cada 30 días | US$3 | `TOPE_USD_MES` |

Al llegar a un tope, la página lo avisa y dice cuándo se puede volver (`panel/cupo.js`). Los ejemplos no gastan el cupo del visitante y se abren aunque no queden tokens: los lee el código, sin GPT.

El costo máximo se aparta antes de llamar a GPT. `evaluar.py` no pasa por estos topes.
Cada visitante ve solo sus facturas y se borran a los 2 días. Leer una cotización o una factura corregida también gasta una lectura.

## Límites
- Las 12 facturas medidas son inventadas y limpias. Con facturas reales la precisión puede bajar.
- Como todo se borra a los 2 días, solo detecta repetidas dentro de ese tiempo. Para uso diario hacen falta cuentas de usuario y guardar el historial.
- Escucha solo en este equipo. Detrás de un proxy hay que leer de él la conexión real para que el tope por conexión funcione.
- No está conectado a un correo ni a un banco: los pasos de n8n quedan anotados en el caso.

## En línea
https://facturas.ivanstudioai.tech, en `/opt/agente-facturas` del VPS: la demo y su propio n8n en contenedores aparte (`publicar/`). Solo nginx la ve desde afuera.
```bash
# actualizar (no sube .env ni datos)
COPYFILE_DISABLE=1 tar czf - --exclude .env --exclude .venv --exclude datos --exclude __pycache__ . | ssh vps-tunel 'tar xzf - -C /opt/agente-facturas --no-same-owner && cd /opt/agente-facturas/publicar && docker compose up -d --build app'
```
Sin `/opt/agente-facturas/.env` (la llave de GPT) solo abre los ejemplos y avisa «La lectura está en pausa».
Los topes: 5 lecturas por visitante y 10 por conexión al día; US$0,50 al día y US$3 al mes entre todos.
