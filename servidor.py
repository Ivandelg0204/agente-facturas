"""Panel y API. En este equipo: uv run python servidor.py  (LECTURA=simulada para no gastar). En internet: publicar/"""
import hashlib, io, ipaddress, os, secrets, threading
from contextlib import closing
from datetime import date
from time import gmtime, sleep
from urllib.parse import unquote
import httpx
import pypdfium2 as pdfium
import uvicorn
from fastapi import BackgroundTasks, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
import agente as ag
import investigador as inv

DATOS = ag.AQUI / "datos"
DATOS.mkdir(exist_ok=True)
MAXIMO = 10 * 1024 * 1024
MAX_FACTURAS = 40  # por visitante
N8N = os.environ.get("N8N_URL", "").rstrip("/")  # vacío: los pasos se hacen aquí y la pantalla lo dice
SIMULADO = ag.LECTOR is ag.leer_simulado
SEMILLA = ["05-sin-iva", "02-papeleria", "03-servidores", "01-cafe"]
PUBLICO = os.environ.get("PUBLICO") == "1"  # detrás de nginx, que manda la conexión real de quien visita
Image.MAX_IMAGE_PIXELS = 40_000_000  # una foto de más de 80 megapíxeles se rechaza: agotaría la memoria
app = FastAPI(title="Agente de facturas", docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/panel", StaticFiles(directory=ag.AQUI / "panel"))
app.mount("/ejemplos", StaticFiles(directory=ag.AQUI / "ejemplos"))


@app.middleware("http")
async def sin_versiones_viejas(request: Request, seguir):
    r = await seguir(request)
    r.headers.setdefault("Cache-Control", "no-cache")
    return r


def db():
    return closing(ag.abrir(DATOS / "facturas.db"))


def visitante(request: Request, response: Response) -> tuple[str, str]:
    """(sesión, conexión). La sesión se puede borrar; por eso también se cuenta la conexión y el dinero total."""
    sesion = request.cookies.get("sesion", "")
    if not (len(sesion) == 32 and sesion.isalnum()):
        sesion = secrets.token_hex(16)
        response.set_cookie("sesion", sesion, max_age=86400 * 30, httponly=True, samesite="strict",
                            secure=request.url.scheme == "https")
    ip = ipaddress.ip_address(request.client.host)
    if ip.version == 6:  # una casa recibe millones de direcciones IPv6: se cuenta el bloque completo
        ip = ip.ipv4_mapped or ipaddress.ip_network((ip, 64), strict=False)
    return sesion, str(ip)


def ver(d, i: int, sesion: str) -> dict:
    try:
        f = ag.ver(d, i, sesion)
    except KeyError:
        raise HTTPException(404, "No existe esa factura.")
    c = inv.Caso(d, i, sesion)
    f["alertas"], f["propia"], f["comparada"] = c.impide_pagar(), c.propia, bool(c.orden()[0])
    return f


def limpiar_pdf(d) -> None:
    """Los PDF de una factura borrada también se borran."""
    vivas = {r[0] for r in d.execute("select huella from facturas")}
    for p in DATOS.glob("*.pdf"):
        if p.stem not in vivas:
            p.unlink(missing_ok=True)


def sembrar(d, sesion: str, ip: str) -> None:
    """Primera visita: cuatro facturas ya leídas para que el panel no salga vacío. No gasta."""
    if d.execute("select 1 from sesiones where id=?", (sesion,)).fetchone() or ag.usadas(d, "ip", ip, "visita") >= ag.TOPE_VISITAS:
        return
    if d.execute("insert or ignore into sesiones values(?,?)", (sesion, ag.ahora())).rowcount == 0:
        return
    d.execute("insert into lecturas(sesion,ip,usd,fecha,tipo) values(?,?,0,?,'visita')", (sesion, ip, ag.ahora()))
    for n in SEMILLA:
        pdf = (ag.AQUI / f"ejemplos/{n}.pdf").read_bytes()
        i, _ = ag.procesar(d, pdf, f"{n}.pdf", ag.leer_simulado, sesion)
        inv.investigar(d, i, sesion, "", simulado=True)
        (DATOS / f"{ag.ver(d, i, sesion)['huella']}.pdf").write_bytes(pdf)


def caducar() -> None:
    """Nada se guarda más de 2 días, aunque nadie vuelva a entrar."""
    while True:
        with db() as d:
            ag.borrar(d, "creada<?", ag.hace(days=2))
            d.execute("delete from sesiones where creada<?", (ag.hace(days=30),))
            d.execute("delete from lecturas where fecha<?", (ag.hace(days=31),))
            limpiar_pdf(d)
        sleep(3600)


@app.api_route("/", methods=["GET", "HEAD"])
def panel():
    return FileResponse(ag.AQUI / "panel/index.html")


@app.get("/api/facturas")
def lista(request: Request, response: Response):
    sesion, ip = visitante(request, response)
    with db() as d:
        sembrar(d, sesion, ip)
        return {"simulado": SIMULADO, "n8n": bool(N8N), "restantes": None if SIMULADO else ag.restantes(d, sesion, ip),
                "tope": ag.TOPE_SESION, "cupo": {"motivo": "pausa"} if SIMULADO else ag.cupo(d, sesion, ip),
                "facturas": [ver(d, r["id"], sesion) for r in d.execute("select id from facturas where sesion=? order by id desc", (sesion,))]}


@app.get("/api/facturas/{i}")
def una(i: int, request: Request, response: Response):
    with db() as d:
        return ver(d, i, visitante(request, response)[0])


@app.post("/api/reiniciar")
def reiniciar(request: Request, response: Response):
    """Deja la mesa vacía. Los topes de uso no se reinician."""
    sesion, _ = visitante(request, response)
    with db() as d:
        d.execute("insert or ignore into sesiones values(?,?)", (sesion, ag.ahora()))
        ag.borrar(d, "sesion=?", sesion)
        limpiar_pdf(d)
    return {"ok": True}


def investigar(i: int, sesion: str, ip: str) -> None:
    with db() as d:
        f = d.execute("select uso from facturas where id=?", (i,)).fetchone()
        inv.investigar(d, i, sesion, ip, SIMULADO or bool(f) and '"simulado"' in f["uso"])  # si se leyó sin IA, se revisa sin IA


TURNO = threading.Lock()


def con_pdfium(funcion, *a):
    """pdfium no admite dos usos a la vez: tumba el servidor completo. Sus objetos se liberan dentro del turno."""
    with TURNO:
        return funcion(*a)


def contar(pdf: bytes) -> tuple[int, int]:
    with pdfium.PdfDocument(pdf) as doc:
        n = len(doc)
        return n, sum(doc[i].get_textpage().count_chars() for i in range(min(n, ag.MAX_PAGINAS)))


def dibujar(ruta) -> bytes:
    with pdfium.PdfDocument(ruta) as doc:
        doc[0].render(scale=min(1.6, 2000 / max(doc[0].get_size()))).to_pil().save(b := io.BytesIO(), "PNG")
    return b.getvalue()


def a_pdf(archivo: bytes) -> bytes:
    """Una foto se vuelve un PDF de una página. Luego se revisa el tamaño."""
    if not archivo.startswith(b"%PDF"):
        try:
            foto = ImageOps.exif_transpose(Image.open(io.BytesIO(archivo), formats=("JPEG", "PNG", "WEBP"))).convert("RGB")
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
            raise HTTPException(415, "Envía un PDF o una foto JPG, PNG o WEBP.")
        foto.thumbnail((2200, 2200))
        foto.save(b := io.BytesIO(), "PDF", resolution=150, creationDate=gmtime(0), modDate=gmtime(0))  # fecha fija: la misma foto da el mismo archivo
        archivo = b.getvalue()
    try:
        paginas, letras = con_pdfium(contar, archivo)
    except pdfium.PdfiumError:
        raise HTTPException(415, "Ese archivo no es un PDF válido.")
    if paginas > ag.MAX_PAGINAS:
        raise HTTPException(413, f"El PDF tiene más de {ag.MAX_PAGINAS} páginas.")
    if letras > ag.MAX_LETRAS:
        raise HTTPException(413, "El PDF tiene demasiado texto para ser una factura.")
    return archivo


def leer(funcion, *datos):
    """Los errores de lectura y de tope, en palabras para la persona."""
    try:
        return funcion(*datos)
    except ag.TopeAlcanzado as e:
        raise HTTPException(429, str(e))
    except ag.LecturaFallida as e:
        raise HTTPException(502, str(e))


def guardar(archivo: bytes, nombre: str, sesion: str, ip: str) -> dict:
    pdf = a_pdf(archivo)
    propia = hashlib.sha256(pdf).hexdigest() not in inv.EJEMPLOS
    with db() as d:
        if d.execute("select count(*) from facturas where sesion=?", (sesion,)).fetchone()[0] >= MAX_FACTURAS:
            raise HTTPException(429, "Tienes muchas facturas en la mesa. Límpiala para seguir.")
        # los ejemplos no le gastan el cupo a la persona, y se abren aunque no queden tokens
        sin_ia = not propia and (ag.sin_dinero(d) or ag.usadas(d, "sesion", sesion, "ejemplo") >= ag.TOPE_SESION or ag.usadas(d, "ip", ip, "ejemplo") >= ag.TOPE_IP)
        i, nueva = leer(ag.procesar, d, pdf, nombre, ag.leer_simulado if sin_ia else ag.LECTOR, sesion, ip, SIMULADO, "lectura" if propia else "ejemplo")
        if propia:  # con facturas reales en la mesa, los ejemplos estorban
            for r in d.execute("select id, huella from facturas where sesion=?", (sesion,)).fetchall():
                if r["huella"] in inv.EJEMPLOS:
                    ag.borrar(d, "id=?", r["id"])
        f = ver(d, i, sesion)
        (DATOS / f"{f['huella']}.pdf").write_bytes(pdf)
        return {**f, "nueva": nueva}


async def recibir(request: Request) -> bytes:
    if request.headers.get("content-type", "").split(";")[0] not in ("application/pdf", "image/jpeg", "image/png", "image/webp"):
        raise HTTPException(415, "Envía un PDF o una foto JPG, PNG o WEBP.")  # además obliga al navegador a pedir permiso si viene de otra web
    datos = b""
    async for parte in request.stream():
        datos += parte
        if len(datos) > MAXIMO:
            raise HTTPException(413, "El archivo pesa más de 10 MB.")
    return datos


@app.post("/api/facturas")
async def subir(request: Request, response: Response, tareas: BackgroundTasks, archivo: str = "factura.pdf"):
    pdf = await recibir(request)
    quien = visitante(request, response)
    f = await run_in_threadpool(guardar, pdf, unquote(archivo)[:120], *quien)
    if f["nueva"]:
        tareas.add_task(investigar, f["id"], *quien)
    return f


# --- Trabajar con facturas propias ---
class LineaCambio(BaseModel):
    descripcion: str = Field(max_length=200)
    cantidad: float | None = Field(None, allow_inf_nan=False)
    precio_unitario: float | None = Field(None, allow_inf_nan=False)
    total: float | None = Field(None, allow_inf_nan=False)


class Cambios(BaseModel):
    proveedor: str = Field("", max_length=160)
    nit: str = Field("", max_length=30)
    numero: str = Field("", max_length=40)
    fecha_emision: date | None = None
    fecha_vencimiento: date | None = None
    subtotal: float | None = Field(None, allow_inf_nan=False)
    iva: float | None = Field(None, allow_inf_nan=False)
    ajustes: float | None = Field(None, allow_inf_nan=False)
    total: float | None = Field(None, allow_inf_nan=False)
    lineas: list[LineaCambio] = Field(max_length=60)


def propia(d, i: int, sesion: str) -> inv.Caso:
    if not ver(d, i, sesion)["propia"]:
        raise HTTPException(409, "Los ejemplos no se pueden cambiar.")
    return inv.Caso(d, i, sesion)


def intentar(funcion, *a, **k):
    try:
        return funcion(*a, **k)
    except KeyError:
        raise HTTPException(404, "No existe esa factura.")
    except ValueError as e:
        raise HTTPException(409, str(e))


@app.put("/api/facturas/{i}/datos")
def corregir(i: int, c: Cambios, request: Request, response: Response, tareas: BackgroundTasks):
    """La persona arregla lo que GPT leyó mal."""
    sesion, ip = visitante(request, response)
    with db() as d:
        antes = propia(d, i, sesion).f
        nueva = ag.Factura(**{**antes.model_dump(), **{k: None if v == "" else v for k, v in c.model_dump().items()}})
        intentar(inv.reabrir, d, i, sesion, "editada", nueva)
        tareas.add_task(investigar, i, sesion, ip)
        return ver(d, i, sesion)


@app.post("/api/facturas/{i}/adjunto")
async def adjuntar(i: int, como: str, request: Request, response: Response, tareas: BackgroundTasks):
    """«acordado»: la cotización u orden para comparar. «corregida»: la que volvió a mandar el proveedor."""
    quien, datos = visitante(request, response), await recibir(request)
    return await run_in_threadpool(leer_adjunto, i, como, datos, quien, tareas)


def leer_adjunto(i: int, como: str, archivo: bytes, quien: tuple[str, str], tareas: BackgroundTasks) -> dict:
    with db() as d:
        c, espera = propia(d, i, quien[0]), {"acordado": "pendiente", "corregida": "esperando"}.get(como)
        if c.fila["estado"] != espera:  # antes de gastar una lectura
            raise HTTPException(409, "Ese archivo no va en este paso.")
        f, _ = leer(ag.leer_con_tope, d, a_pdf(archivo), ag.LECTOR, *quien, SIMULADO)
        if como == "acordado":
            intentar(inv.reabrir, d, i, quien[0], "orden", acordado=f.model_dump(mode="json", exclude={"orden_oculta", "correo"}))
            tareas.add_task(investigar, i, *quien)
        else:
            intentar(inv.responder, d, i, quien[0], "libre", corregida=f)
            tareas.add_task(avisar_respuesta, i, *quien)
        return ver(d, i, quien[0])


@app.delete("/api/facturas/{i}")
def quitar(i: int, request: Request, response: Response):
    with db() as d:
        propia(d, i, visitante(request, response)[0])
        ag.borrar(d, "id=?", i)
        limpiar_pdf(d)
    return {"ok": True}


@app.get("/api/facturas/{i}/pagina.png")
def pagina(i: int, request: Request, response: Response):
    with db() as d:
        huella = ver(d, i, visitante(request, response)[0])["huella"]
    return Response(con_pdfium(dibujar, DATOS / f"{huella}.pdf"), media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})


# --- La persona decide y n8n ejecuta ---
class Decision(BaseModel):
    decision: str
    nota: str = Field("", max_length=500)
    mensaje: str | None = Field(None, max_length=1500)
    para: str | None = Field(None, max_length=200)


class Respuesta(BaseModel):
    clase: str
    texto: str = Field("", max_length=600)


class Paso(BaseModel):
    token: str
    paso: str = Field(max_length=40)
    texto: str = Field("", max_length=300)
    reanudar: str | None = Field(None, max_length=600)


def primera_vez(d, token: str, paso: str) -> bool:
    """n8n reintenta si algo falla: cada paso se anota una sola vez."""
    return d.execute("insert or ignore into pasos_n8n values(?,?)", (token, paso)).rowcount == 1


# no hay banco ni correo conectados: se dice lo que de verdad pasó
REAL = {"correo": "El correo está listo para enviar.", "tesoreria": "Quedó en la lista por pagar. El pago se hace desde el banco.",
        "aviso": "Falta avisarle al proveedor: aquí no sale ningún mensaje.",
        "pagar": "Quedó en la lista por pagar. El pago se hace desde el banco.", "escribir": "El correo está listo para enviar.", "rechazar": "Factura archivada. No se va a pagar."}


def decir(paso: str, texto: str) -> str:
    return REAL.get(paso) or texto.replace("Pago programado para", "Anotada para pagar")


def ejecutar(i: int, orden: dict, ip: str) -> None:
    token = secrets.token_hex(16)
    with db() as d:
        d.execute("insert into vueltas(token,factura,ip) values(?,?,?)", (token, i, ip))
        if N8N:
            try:
                httpx.post(f"{N8N}/webhook/facturas-decision", json={"token": token, **orden}, timeout=6).raise_for_status()
                return
            except httpx.HTTPError:
                pass
        ag.anotar(d, i, "n8n", paso=orden["accion"], texto=REAL[orden["accion"]], local=True)


def despertar(d, token: str) -> None:
    """La respuesta del proveedor pone al agente a trabajar otra vez. Gana quien llegue primero: n8n o el plan B."""
    r = d.execute("select factura, ip, sesion from vueltas v join facturas f on f.id=v.factura where token=?", (token,)).fetchone()
    if r and primera_vez(d, token, "despertar"):
        ag.anotar(d, r["factura"], "n8n", paso="despertar", texto="Llegó la respuesta. Vuelvo a revisar.")
        threading.Thread(target=investigar, args=(r["factura"], r["sesion"], r["ip"]), daemon=True).start()


def avisar_respuesta(i: int, sesion: str, ip: str) -> None:
    with db() as d:
        v = d.execute("select token, reanudar from vueltas where factura=? order by rowid desc limit 1", (i,)).fetchone()
        if v and v["reanudar"]:
            try:
                httpx.post(v["reanudar"], json={"respondio": True}, timeout=6).raise_for_status()
                sleep(8)  # si n8n no despierta al agente en 8 segundos, lo hacemos aquí
            except httpx.HTTPError:
                pass
        if not v or primera_vez(d, v["token"], "despertar"):
            investigar(i, sesion, ip)


@app.post("/api/facturas/{i}/decision")
def decidir(i: int, c: Decision, request: Request, response: Response, tareas: BackgroundTasks):
    sesion, ip = visitante(request, response)
    with db() as d:
        orden = intentar(inv.decidir, d, i, sesion, c.decision, c.nota, c.mensaje, c.para)
        tareas.add_task(ejecutar, i, orden, ip)
        return ver(d, i, sesion)


@app.post("/api/facturas/{i}/respuesta")
def contestar(i: int, c: Respuesta, request: Request, response: Response, tareas: BackgroundTasks):
    sesion, ip = visitante(request, response)
    with db() as d:
        intentar(inv.responder, d, i, sesion, c.clase, c.texto)
        tareas.add_task(avisar_respuesta, i, sesion, ip)
        return ver(d, i, sesion)


@app.post("/api/n8n/paso")
def paso(p: Paso):
    """Solo sirve con la llave de un solo caso que se le dio a n8n al aprobar."""
    with db() as d:
        v = d.execute("select factura from vueltas where token=?", (p.token,)).fetchone()
        if not v:
            raise HTTPException(404, "Esa llave no existe.")
        if p.paso == "despertar":
            despertar(d, p.token)
        elif p.paso == "silencio" and d.execute("select estado from facturas where id=?", (v["factura"],)).fetchone()[0] != "esperando":
            pass  # la espera venció, pero el caso ya siguió por otro lado
        elif primera_vez(d, p.token, p.paso):
            if p.reanudar and N8N and p.reanudar.startswith(N8N + "/"):  # solo se llama de vuelta a nuestro n8n
                d.execute("update vueltas set reanudar=? where token=?", (p.reanudar, p.token))
            ag.anotar(d, v["factura"], "n8n", paso=p.paso, texto=decir(p.paso, p.texto))
    return {"ok": True}


if __name__ == "__main__":
    threading.Thread(target=caducar, daemon=True).start()
    uvicorn.run(app, host="0.0.0.0" if PUBLICO else "127.0.0.1", port=int(os.environ.get("PORT", 8796)),
                proxy_headers=PUBLICO, forwarded_allow_ips="*" if PUBLICO else None, access_log=not PUBLICO)
