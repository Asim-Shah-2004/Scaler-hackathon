FROM node:22-alpine AS web
ARG NPM_CONFIG_REGISTRY=""
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN NPM_CONFIG_REGISTRY="${NPM_CONFIG_REGISTRY:-https://registry.npmjs.org/}" npm ci --no-audit --no-fund
COPY web/ ./
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN npx vite build

FROM python:3.12-slim AS app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
ARG PIP_INDEX_URL=""
ARG PIP_TRUSTED_HOST=""
WORKDIR /app
COPY backend/pyproject.toml ./
COPY backend/app ./app
RUN PIP_INDEX_URL="${PIP_INDEX_URL:-https://pypi.org/simple}" PIP_TRUSTED_HOST="${PIP_TRUSTED_HOST}" pip install ".[gcp]" && useradd --create-home --uid 10001 carerelay && mkdir -p /app/data && chown carerelay /app/data
COPY --from=web /web/dist ./static
COPY site ./site
USER carerelay
ENV PORT=8000
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s CMD python -c "import urllib.request,os; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/v1/health', timeout=2)"
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*' --timeout-keep-alive 75"]
