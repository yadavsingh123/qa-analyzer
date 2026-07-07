dir backend\.venv
#!/usr/bin/env bash
# Run from: qa-analyzer/frontend/
set -e
echo "🎨 Starting QA Analyzer Frontend..."

if [ ! -d "node_modules" ]; then
  echo "📦 Installing npm packages..."
  npm install
fi

echo "🚀 Starting Vite dev server on http://localhost:5173"
npm run dev
