#!/usr/bin/env bash
# Run from: qa-analyzer/backend/
set -e
echo "🧪 Starting QA Analyzer Backend..."

if [ ! -d ".venv" ]; then
  echo "📦 Creating virtual environment..."
  python3 -m venv .venv
fi

source .venv/bin/activate

echo "📦 Installing dependencies..."
pip install -q -r requirements.txt

if [ ! -f ".env" ]; then
  echo "⚠️  No .env found. Copy .env.example and fill in your values."
  exit 1
fi

echo "🚀 Starting FastAPI on http://localhost:8000"
echo "📚 API Docs: http://localhost:8000/docs"
uvicorn backend.main:app --reload --port 8000 --host 0.0.0.0
