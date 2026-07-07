# 🧪 QA Requirement Analyzer

A full-stack intelligent QA dashboard that connects to Jira, uses Google Gemini AI to analyze requirements, and generates structured QA artifacts — Traceability Matrix, Risk Matrix, Test Scenarios, Gap Analysis, and more.

---

## 🏗️ Stack

| Layer      | Technology                        |
|------------|-----------------------------------|
| Frontend   | React 18 + Vite + Recharts        |
| Backend    | Python 3.11+ + FastAPI            |
| Database   | SQLite (via SQLAlchemy async)      |
| AI         | Google Gemini 1.5 Flash           |
| Auth       | JWT (python-jose + passlib/bcrypt)|
| Jira       | Jira REST API v3                  |

---

## 📁 Project Structure

```
qa-analyzer/
├── backend/
│   ├── main.py              # FastAPI app entry
│   ├── config.py            # Settings from .env
│   ├── .env                 # YOUR SECRETS (never commit)
│   ├── requirements.txt
│   ├── db/
│   │   └── database.py      # SQLAlchemy models + init
│   ├── routers/
│   │   ├── auth.py          # /api/auth/*
│   │   ├── jira.py          # /api/jira/*
│   │   └── analysis.py      # /api/analysis/*
│   └── services/
│       ├── auth_service.py  # JWT helpers
│       ├── jira_service.py  # Jira API client
│       ├── gemini_service.py# Gemini AI client
│       └── export_service.py# Excel/CSV exports
├── frontend/
│   ├── src/
│   │   ├── App.jsx          # Router + layout
│   │   ├── context/AuthContext.jsx
│   │   ├── services/api.js  # Axios client
│   │   ├── components/      # UI, Sidebar, IssueTable
│   │   ├── pages/           # All 7 pages
│   │   └── utils/helpers.js
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── seed_admin.py            # Create first users
├── start_backend.sh
└── start_frontend.sh
```

---

## ⚡ Quick Start

### 1 — Prerequisites
- Python 3.11+
- Node.js 20+
- A Jira Cloud account with API token
- A Google Gemini API key (free at aistudio.google.com)

### 2 — Configure environment

Edit `backend/.env` with your real values:

```env
JIRA_BASE_URL=https://yourorg.atlassian.net
JIRA_EMAIL=you@company.com
JIRA_API_TOKEN=your_jira_token
JIRA_PROJECT_KEY=YOUR_PROJECT
GEMINI_API_KEY=your_gemini_key
SECRET_KEY=any-long-random-string
```

### 3 — Start the backend

```bash
cd qa-analyzer
python -m venv backend/.venv
source backend/.venv/bin/activate       # Windows: backend\.venv\Scripts\activate
pip install -r backend/requirements.txt

# Seed the admin user
python seed_admin.py

# Start the API server
uvicorn backend.main:app --reload --port 8000
```

API runs at http://localhost:8000  
Swagger docs at http://localhost:8000/docs

### 4 — Start the frontend

```bash
cd frontend
npm install
npm run dev
```

App runs at http://localhost:5173

### 5 — Login

| Username  | Password    | Role     |
|-----------|-------------|----------|
| admin     | admin123    | admin    |
| qa.lead   | qalead123   | qa_lead  |

---

## 🔑 Getting API Keys

### Jira API Token
1. Go to https://id.atlassian.com/manage-profile/security/api-tokens
2. Click **Create API token**
3. Copy and paste into `.env` as `JIRA_API_TOKEN`

### Google Gemini API Key
1. Go to https://aistudio.google.com/apikey
2. Click **Create API key**
3. Copy and paste into `.env` as `GEMINI_API_KEY`
4. Free tier is sufficient for development

---

## 🚀 Workflow

1. **Login** → Register or use seeded credentials
2. **Dashboard** → Click "🔄 Sync Jira" to fetch Stories, Bugs, Tech Debt
3. **Browse** → Filter issues in Stories / Bugs / Tech Debt tabs
4. **Analyze** → Click "🧠 Run Analysis" (or from an issue tab)
5. **Traceability** → Select a session to view requirement → test mapping
6. **Risk Matrix** → View probability × impact grid with mitigation
7. **Export** → Download Excel/CSV from any tab

---

## 📡 API Endpoints

```
POST  /api/auth/register       Register user
POST  /api/auth/login          Login (returns JWT)
GET   /api/auth/me             Current user

POST  /api/jira/sync           Sync issues from Jira
GET   /api/jira/issues         List issues (filterable)
GET   /api/jira/stats          Counts by type/status/priority
GET   /api/jira/export/excel   Download Excel
GET   /api/jira/export/csv     Download CSV

POST  /api/analysis/run        Run Gemini analysis
GET   /api/analysis/sessions   List past sessions
GET   /api/analysis/sessions/{id}         Session detail
GET   /api/analysis/sessions/{id}/export/traceability  Excel
GET   /api/analysis/sessions/{id}/export/risk          Excel
```

---

## 🔒 Security Notes

- Never commit `.env` to Git — it's in `.gitignore`
- Change `SECRET_KEY` before any team/production use
- Jira token is stored only in `.env`, never in the database
- JWT tokens expire after 8 hours by default

---

## 🛣️ Next Steps (Phase 2+)

- [ ] Docker Compose for one-command startup
- [ ] Multi-project Jira support
- [ ] Xray test case push integration
- [ ] Jenkins pipeline trigger from dashboard
- [ ] LambdaTest results correlation
- [ ] Email/Slack notifications on analysis complete
