FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /extension
COPY pyproject.toml uv.lock requirements-api.lock ./
RUN pip install --no-cache-dir --require-hashes -r requirements-api.lock && useradd --uid 10001 --create-home brenna
COPY src ./src
RUN pip install --no-deps . && mkdir /data && chown 10001:10001 /data
USER 10001:10001
ENV BRENNA33_STORE=/data/research33.sqlite3
CMD ["uvicorn","brenna33.api:create_app","--factory","--host","0.0.0.0","--port","8011"]
