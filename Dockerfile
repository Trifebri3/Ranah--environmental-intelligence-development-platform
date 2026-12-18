# Stage 1: Build React + TypeScript Frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /app/ranah-frontend
COPY ranah-frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY ranah-frontend/ ./
RUN npm run build

# Stage 2: Python FastAPI + Local PyTorch Deep Learning Backend
FROM python:3.12-slim
WORKDIR /app/ranah-backend

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

COPY ranah-backend/requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir -r requirements.txt

COPY ranah-backend/ ./
COPY --from=frontend-builder /app/ranah-frontend/dist /app/ranah-frontend/dist

# Pre-generate synthetic dataset & pre-train PyTorch models at build time so cold start is instant
RUN python scripts/generate_synthetic_data.py && \
    python app/ml/intent_classifier.py && \
    python app/ml/risk_predictor.py

EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
