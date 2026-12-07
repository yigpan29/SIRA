FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

# Usuario sin privilegios y directorio privado de archivos (volumen).
RUN useradd --system --uid 1000 --no-create-home sira \
    && mkdir -p /var/lib/sira/archivos \
    && chown -R sira /var/lib/sira

COPY alembic.ini .
COPY app ./app

USER sira
EXPOSE 8000

# Aplica las migraciones pendientes y arranca la API.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
