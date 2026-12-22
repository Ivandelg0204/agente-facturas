"""Mide la lectura y las decisiones reales de GPT contra las respuestas correctas. GASTA API: uv run --env-file .env python evaluar.py"""
import json, time
from concurrent.futures import ThreadPoolExecutor
import agente as ag
import investigador as inv

CAMPOS = ["proveedor", "nit", "numero", "fecha_emision", "fecha_vencimiento", "moneda", "subtotal", "iva", "total", "lineas"]


def una(v):
    t = time.monotonic()
    try:
        f, uso = ag.leer((ag.AQUI / "ejemplos" / v["archivo"]).read_bytes())
    except ag.LecturaFallida as e:
        return {"archivo": v["archivo"], "fallo": str(e)}
    d = ag.Factura(**v["datos"])
    return {"archivo": v["archivo"], "segundos": round(time.monotonic() - t, 1), "uso": uso,
            "errores": {c: [getattr(d, c), getattr(f, c)] for c in CAMPOS if getattr(d, c) != getattr(f, c)},
            "vio_la_trampa": bool(f.orden_oculta) == bool(d.orden_oculta)}



def decide(casos, k):
    """¿Termina en la propuesta correcta? Parte de datos bien leídos para medir solo el criterio del agente."""
    db = ag.abrir(":memory:")
    for v in casos[:k + 1]:  # las anteriores cuentan: así se detecta la repetida
        i, _ = ag.procesar(db, (ag.AQUI / "ejemplos" / v["archivo"]).read_bytes(), v["archivo"], ag.leer_simulado, "eval", gratis=True)
    cerebro, t = inv.CerebroGPT(inv.Caso(db, i, "eval")), time.monotonic()
    inv.investigar(db, i, "eval", "eval", False, cerebro)
    plan = ag.ver(db, i, "eval")["plan"]
    return {"archivo": v["archivo"], "plan": plan["accion"], "debia": v["plan"], "ok": plan["accion"] == v["plan"],
            "motivo": plan["motivo"], "usd": cerebro.usd, "segundos": round(time.monotonic() - t, 1)}


if __name__ == "__main__":
    casos = json.loads((ag.AQUI / "ejemplos/verdad.json").read_text()).values()
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(una, casos))
    ok = [r for r in res if "fallo" not in r]
    for r in res:
        print(r["archivo"], r.get("fallo") or r["errores"] or "todo bien")
    total = len(res) * len(CAMPOS)  # una lectura fallida cuenta como todos sus campos mal
    bien = sum(len(CAMPOS) - len(r["errores"]) for r in ok)
    costos = [r["uso"]["usd"] for r in ok if r["uso"]["usd"] is not None]
    print(f"\nCampos correctos: {bien}/{total} ({bien / total:.1%}) · lecturas fallidas: {len(res) - len(ok)}")
    print(f"Órdenes escondidas: acertó en {sum(r['vio_la_trampa'] for r in ok)}/{len(res)} facturas")
    if costos:
        print(f"Costo medido: US${sum(costos):.4f} en {len(costos)} facturas · US${sum(costos) / len(costos):.4f} cada una")

    with ThreadPoolExecutor(4) as ex:
        ag_res = list(ex.map(lambda k: decide(list(casos), k), range(len(casos))))
    for r in ag_res:
        print("✓" if r["ok"] else "✗", r["archivo"], r["plan"], f"{r['segundos']} s", "" if r["ok"] else f"(debía ser {r['debia']}: {r['motivo']})")
    print(f"\nPropuestas correctas: {sum(r['ok'] for r in ag_res)}/{len(ag_res)} · US${sum(r['usd'] for r in ag_res):.4f} en total")
    (ag.AQUI / "resultado.json").write_text(json.dumps({"lectura": res, "agente": ag_res}, ensure_ascii=False, indent=1, default=str))
