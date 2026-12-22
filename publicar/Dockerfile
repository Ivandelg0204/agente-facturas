FROM python:3.13-slim
RUN pip install --no-cache-dir uv && useradd -u 10001 -m app
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY agente.py investigador.py servidor.py empresa.json ./
COPY ejemplos ejemplos
COPY panel panel
RUN mkdir datos && chown app datos
USER app
ENV PUBLICO=1 PYTHONUNBUFFERED=1
CMD [".venv/bin/python", "servidor.py"]
