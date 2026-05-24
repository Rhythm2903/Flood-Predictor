from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    HRFlowable, PageBreak, Preformatted
)
from reportlab.lib.enums import TA_LEFT, TA_CENTER

# ── UPDATED LOCAL WINDOWS PATH ───────────────────────────────────────────────
OUT = r"E:\flood-predictor\floodwatch_project_brief.pdf"

doc = SimpleDocTemplate(
    OUT, pagesize=letter,
    leftMargin=0.85*inch, rightMargin=0.85*inch,
    topMargin=0.85*inch, bottomMargin=0.85*inch,
    title="FloodWatch v2.1 — Project Brief",
    author="FloodWatch"
)

W = letter[0] - 1.7*inch

# ── Palette ───────────────────────────────────────────────────────────────────
DARK   = colors.HexColor("#0a0f1a")
MID    = colors.HexColor("#141d2e")
ACCENT = colors.HexColor("#63b3ed")
GREEN  = colors.HexColor("#68d391")
MUTED  = colors.HexColor("#718096")
TEXT   = colors.HexColor("#1a202c")
WARN   = colors.HexColor("#f6ad55")
DANGER = colors.HexColor("#fc8181")
WHITE  = colors.white

# ── Styles ────────────────────────────────────────────────────────────────────
base = getSampleStyleSheet()

def S(name, **kw):
    s = ParagraphStyle(name, **kw)
    return s

TITLE = S("TITLE", fontSize=26, fontName="Helvetica-Bold", textColor=WHITE,
          spaceAfter=4, leading=30)
SUBTITLE = S("SUBTITLE", fontSize=11, fontName="Helvetica", textColor=ACCENT,
             spaceAfter=2, leading=14)
TAG = S("TAG", fontSize=8, fontName="Helvetica", textColor=GREEN,
        spaceAfter=12, leading=10)

H1 = S("H1", fontSize=13, fontName="Helvetica-Bold", textColor=ACCENT,
       spaceBefore=14, spaceAfter=6, leading=16)
H2 = S("H2", fontSize=10, fontName="Helvetica-Bold", textColor=TEXT,
       spaceBefore=8, spaceAfter=4, leading=13)
BODY = S("BODY", fontSize=9.5, fontName="Helvetica", textColor=TEXT,
         spaceAfter=5, leading=14)
MONO = S("MONO", fontSize=8.2, fontName="Courier", textColor=colors.HexColor("#2d3748"),
         spaceAfter=4, leading=12, backColor=colors.HexColor("#edf2f7"),
         borderPadding=(4,6,4,6))
MUTED_S = S("MUTED", fontSize=8.5, fontName="Helvetica", textColor=MUTED,
            spaceAfter=3, leading=12)

def hr(): return HRFlowable(width="100%", thickness=0.5, color=ACCENT, spaceAfter=8, spaceBefore=4)
def sp(n=6): return Spacer(1, n)

# ── Header banner ─────────────────────────────────────────────────────────────
def header_table():
    inner = [
        [Paragraph("FloodWatch v2.1", TITLE)],
        [Paragraph("Flood Risk Command — Project Brief", SUBTITLE)],
        [Paragraph("LLM Context Document  //  GloFAS · Open-Meteo · React · FastAPI", TAG)],
    ]
    t = Table([[Table(inner, colWidths=[W-1.2*inch])]], colWidths=[W])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0,0),(-1,-1), DARK),
        ("ROUNDEDCORNERS", [8]),
        ("TOPPADDING",   (0,0),(-1,-1), 20),
        ("BOTTOMPADDING",(0,0),(-1,-1), 20),
        ("LEFTPADDING",  (0,0),(-1,-1), 20),
        ("RIGHTPADDING", (0,0),(-1,-1), 20),
    ]))
    return t

# ── Section header ─────────────────────────────────────────────────────────────
def section(title):
    t = Table([[Paragraph(title, S("SH", fontSize=9, fontName="Helvetica-Bold",
                                   textColor=ACCENT, leading=11))]],
              colWidths=[W])
    t.setStyle(TableStyle([
        ("BACKGROUND",    (0,0),(-1,-1), MID),
        ("TOPPADDING",    (0,0),(-1,-1), 6),
        ("BOTTOMPADDING", (0,0),(-1,-1), 6),
        ("LEFTPADDING",   (0,0),(-1,-1), 10),
        ("ROUNDEDCORNERS",[4]),
    ]))
    return t

# ── Key-value table ────────────────────────────────────────────────────────────
def kv_table(rows, col1=1.8*inch):
    data = [[Paragraph(k, S("KL", fontSize=9, fontName="Helvetica-Bold", textColor=MUTED, leading=12)),
             Paragraph(v, S("KV", fontSize=9, fontName="Helvetica", textColor=TEXT, leading=12))]
            for k, v in rows]
    t = Table(data, colWidths=[col1, W-col1])
    t.setStyle(TableStyle([
        ("TOPPADDING",    (0,0),(-1,-1), 4),
        ("BOTTOMPADDING", (0,0),(-1,-1), 4),
        ("LEFTPADDING",   (0,0),(-1,-1), 0),
        ("RIGHTPADDING",  (0,0),(-1,-1), 0),
        ("LINEBELOW",     (0,0),(-1,-2), 0.3, colors.HexColor("#e2e8f0")),
        ("VALIGN",        (0,0),(-1,-1), "TOP"),
    ]))
    return t

# ── Coloured badge row ─────────────────────────────────────────────────────────
def badge_table(items, bg=MID, fg=ACCENT):
    cells = [[Paragraph(item, S("B", fontSize=8.5, fontName="Helvetica-Bold",
                                 textColor=fg, leading=11))] for item in items]
    row = [Table([c], colWidths=[(W-(len(items)-1)*6)/len(items)]) for c in cells]
    t = Table([row], colWidths=[(W-(len(items)-1)*6)/len(items)]*len(items), hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND",    (0,0),(-1,-1), bg),
        ("TOPPADDING",    (0,0),(-1,-1), 5),
        ("BOTTOMPADDING", (0,0),(-1,-1), 5),
        ("LEFTPADDING",   (0,0),(-1,-1), 8),
        ("ROUNDEDCORNERS",[4]),
    ]))
    return t

# ── Code block ────────────────────────────────────────────────────────────────
def code(text):
    t = Table([[Preformatted(text, S("PRE", fontSize=7.8, fontName="Courier",
                                     textColor=colors.HexColor("#2d3748"), leading=11))]],
              colWidths=[W])
    t.setStyle(TableStyle([
        ("BACKGROUND",    (0,0),(-1,-1), colors.HexColor("#edf2f7")),
        ("TOPPADDING",    (0,0),(-1,-1), 8),
        ("BOTTOMPADDING", (0,0),(-1,-1), 8),
        ("LEFTPADDING",   (0,0),(-1,-1), 10),
        ("RIGHTPADDING",  (0,0),(-1,-1), 10),
        ("ROUNDEDCORNERS",[4]),
    ]))
    return t

# ── Risk score explanation table ──────────────────────────────────────────────
def risk_table():
    headers = ["Metric", "Weight", "High Threshold", "Unit"]
    rows = [
        ["Precipitation",   "40%", "> 50",  "mm/day"],
        ["Soil Moisture",   "30%", "> 0.5", "index (×100)"],
        ["River Discharge", "30%", "> 12",  "m³/s"],
    ]
    col_w = [W*0.35, W*0.15, W*0.25, W*0.25]
    hdr_s = S("TH", fontSize=8.5, fontName="Helvetica-Bold", textColor=WHITE, leading=11)
    cel_s = S("TC", fontSize=8.5, fontName="Helvetica", textColor=TEXT, leading=11)
    data = [[Paragraph(h, hdr_s) for h in headers]] + \
           [[Paragraph(c, cel_s) for c in row] for row in rows]
    t = Table(data, colWidths=col_w)
    t.setStyle(TableStyle([
        ("BACKGROUND",    (0,0),(-1,0), DARK),
        ("BACKGROUND",    (0,1),(-1,-1), colors.HexColor("#f7fafc")),
        ("ROWBACKGROUNDS",(0,1),(-1,-1), [colors.white, colors.HexColor("#f7fafc")]),
        ("TOPPADDING",    (0,0),(-1,-1), 5),
        ("BOTTOMPADDING", (0,0),(-1,-1), 5),
        ("LEFTPADDING",   (0,0),(-1,-1), 8),
        ("GRID",          (0,0),(-1,-1), 0.3, colors.HexColor("#e2e8f0")),
        ("VALIGN",        (0,0),(-1,-1), "MIDDLE"),
    ]))
    return t

# ── File tree ─────────────────────────────────────────────────────────────────
FILE_TREE = """\
flood-predictor/
├── api/
│   ├── index.py           # FastAPI backend (Vercel serverless function)
│   └── requirements.txt   # fastapi, requests, uvicorn
├── src/
│   ├── App.jsx            # Full React app — all components, logic, styles
│   └── main.jsx           # Vite entry point (ReactDOM.createRoot)
├── index.html             # HTML shell with <div id="root">
├── package.json           # React 18 + Vite 5 deps
├── vite.config.js         # Dev proxy: /api → localhost:8000
├── vercel.json            # Prod routing: /api/* → api/index.py
├── .python-version        # 3.12 (Vercel constraint)
└── README.md              # Setup + deploy instructions"""

# ── Local dev commands ────────────────────────────────────────────────────────
DEV_CMDS = """\
# 1. Frontend
npm install
npm run dev                          # → http://localhost:5173

# 2. Backend (separate terminal)
python -m venv venv && source venv/bin/activate
pip install -r api/requirements.txt
uvicorn api.index:app --reload --port 8000

# 3. Deploy to Vercel
vercel          # staging preview
vercel --prod   # production"""

API_EXAMPLE = """\
GET /api/predict?lat=29.7604&lon=-95.3698

Response:
{
  "location":   { "lat": 29.7604, "lon": -95.3698 },
  "metrics":    { "peak_river_discharge_m3s": 8.4,
                  "expected_precipitation_mm": 12.1,
                  "soil_moisture_index": 0.312,
                  "weekly_precipitation_mm": 44.2 },
  "prediction": { "flood_predicted": false,
                  "risk_level": "Moderate",
                  "composite_risk_score": 27.6 },
  "forecast":   { "river_discharge": [8.4, 9.1, 11.2, ...],
                  "precipitation":   [12.1, 4.3, 0.0, ...],
                  "trend_rising": true,
                  "high_discharge_days": 0 }
}

GET /api/health   →   { "status": "ok", "version": "2.1.0" }"""

# ── Build story ───────────────────────────────────────────────────────────────
story = []

story += [header_table(), sp(16)]

# 1. Overview
story += [section("1. PROJECT OVERVIEW"), sp(8),
Paragraph("FloodWatch is a lightweight, real-time flood risk predictor for high-risk US geographic regions. "
          "It calculates a composite hydro-risk index from live hydrological telemetry and presents results "
          "through a polished React dashboard. Everything runs on free, open APIs — no paid services, no API keys.", BODY),
sp(6)]

story += [badge_table(["100% FREE", "NO API KEYS", "Vercel Serverless", "Open-Meteo + GloFAS"],
                       bg=colors.HexColor("#ebf8ff"), fg=colors.HexColor("#2b6cb0")), sp(12)]

story += [kv_table([
    ("Goal",       "Predict flood risk for US zones and custom coordinates using live data."),
    ("Users",      "Residents, emergency planners, researchers in flood-prone US regions."),
    ("Deploy",     "Vercel free tier — Python Lambda (50 MB limit) + React static build."),
    ("Data",       "GloFAS river discharge + Open-Meteo precipitation & soil moisture."),
    ("Analysis",   "On-device JavaScript rule engine — no LLM API calls needed at runtime."),
]), sp(16)]

# 2. Tech stack
story += [section("2. TECH STACK — ALL FREE"), sp(8)]
stack = [
    ["Layer",       "Technology",           "Version",  "Cost"],
    ["Frontend",    "React + Vite",         "18 / 5",   "Free"],
    ["Backend",     "FastAPI + Python",     "/ 3.12",   "Free"],
    ["Flood data",  "GloFAS via Open-Meteo","—",        "Free"],
    ["Weather",     "Open-Meteo forecast",  "—",        "Free"],
    ["Deployment",  "Vercel",               "Free tier","Free"],
    ["Analysis",    "JS rule engine",       "On-device","Free"],
]
hdr_s2 = S("TH2", fontSize=8.5, fontName="Helvetica-Bold", textColor=WHITE, leading=11)
cel_s2 = S("TC2", fontSize=8.5, fontName="Helvetica", textColor=TEXT, leading=11)
grn_s  = S("GS",  fontSize=8.5, fontName="Helvetica-Bold", textColor=GREEN, leading=11)
col_w2 = [W*0.22, W*0.28, W*0.18, W*0.12]
sdata  = [[Paragraph(c, hdr_s2) for c in stack[0]]] + \
         [[Paragraph(row[0], cel_s2), Paragraph(row[1], cel_s2),
           Paragraph(row[2], cel_s2), Paragraph(row[3], grn_s)] for row in stack[1:]]
st = Table(sdata, colWidths=col_w2)
st.setStyle(TableStyle([
    ("BACKGROUND",    (0,0),(-1,0), DARK),
    ("ROWBACKGROUNDS",(0,1),(-1,-1), [colors.white, colors.HexColor("#f7fafc")]),
    ("TOPPADDING",    (0,0),(-1,-1), 5),
    ("BOTTOMPADDING", (0,0),(-1,-1), 5),
    ("LEFTPADDING",   (0,0),(-1,-1), 8),
    ("GRID",          (0,0),(-1,-1), 0.3, colors.HexColor("#e2e8f0")),
    ("VALIGN",        (0,0),(-1,-1), "MIDDLE"),
]))
story += [st, sp(16)]

# 3. Directory structure
story += [section("3. DIRECTORY STRUCTURE"), sp(8), code(FILE_TREE), sp(16)]

# 4. Risk model
story += [section("4. COMPOSITE RISK MODEL"), sp(8),
Paragraph("The backend calculates a weighted composite risk score from three hydrological metrics:", BODY),
sp(6), risk_table(), sp(8),
Paragraph("<b>Formula:</b>  risk_score = (precipitation × 0.4) + (soil_moisture × 100 × 0.3) + (peak_discharge × 0.3)", BODY),
sp(4)]
story += [kv_table([
    ("score > 45 OR precip > 50 OR discharge > 12", "→  High risk, flood predicted"),
    ("score > 25 OR discharge > 6 OR precip > 25",   "→  Moderate risk"),
    ("otherwise",                                      "→  Low risk"),
], col1=3.1*inch), sp(16)]

# 5. API reference
story += [section("5. BACKEND API REFERENCE"), sp(8), code(API_EXAMPLE), sp(16)]

# 6. Frontend components
story += [section("6. FRONTEND COMPONENT MAP  (src/App.jsx)"), sp(8),
kv_table([
    ("App",           "Root component. Owns all state: result, loadingIndex, activeZone, error, custom coords."),
    ("ZoneButton",    "Preset zone tile. Highlights active/loading states via border color and animation."),
    ("MetricCard",    "Displays a single metric (value + unit + label) in the 3-column grid."),
    ("ForecastBars",  "7-day river discharge bar chart. Bars colour by threshold: blue / amber / red."),
    ("InsightBlock",  "Coloured left-border card for each AI analysis paragraph (ok / warn / danger)."),
    ("Checklist",     "Interactive tick-off action list. Items adapt per risk level. State local to component."),
    ("ResultPanel",   "Composes all of the above into the result card. Calls generateInsights() for text."),
    ("generateInsights()", "Pure JS function — produces 3 InsightBlock props from live data. No API call."),
]), sp(16)]

# 7. Local dev
story += [section("7. LOCAL DEVELOPMENT & DEPLOYMENT"), sp(8), code(DEV_CMDS), sp(16)]

# 8. Key constraints
story += [section("8. KEY CONSTRAINTS  (important for modifications)"), sp(8),
kv_table([
    ("Vercel Python limit", "50 MB total — no PyTorch, TensorFlow, numpy, pandas. Use only: fastapi, requests, uvicorn."),
    ("Routing",             "vercel.json rewrites /api/* to api/index.py. vite.config.js proxies /api to :8000 locally."),
    ("No paid APIs",        "All data from Open-Meteo (free, no key). Analysis is pure JS — no LLM call at runtime."),
    ("React state",         "No localStorage/sessionStorage. All state lives in useState hooks, resets on reload."),
    ("Coordinate input",    "Validated: lat ∈ [-90, 90], lon ∈ [-180, 180]. Backend also validates and returns 422."),
    ("Forecast window",     "Always 7 days. Discharge peak = max across all 7 days. Precipitation = today only (index 0)."),
]), sp(16)]

# 9. Feature summary
story += [section("9. FEATURE SUMMARY"), sp(8),
kv_table([
    ("Preset zones",       "6 US high-risk zones: Houston, New Orleans, Miami, Sacramento, Phoenix, Baton Rouge."),
    ("Custom coordinates", "Any lat/lon on Earth — input validated before API call."),
    ("Live telemetry",     "Parallel fetch (Promise.all) to GloFAS + Open-Meteo on every query."),
    ("Risk output",        "Low / Moderate / High badge + flood predicted boolean + composite score bar."),
    ("7-day chart",        "Bar chart of river discharge; red > 12 m³/s, amber > 6, blue otherwise."),
    ("On-device analysis", "3 insight blocks: situation summary, primary driver, 7-day trend."),
    ("Action checklist",   "6 / 5 / 4 items depending on risk level; interactive check-off with strikethrough."),
    ("Error handling",     "Per-fetch timeout (10 s), HTTP status check, user-facing error banner."),
    ("Health endpoint",    "GET /api/health — returns version string, useful for uptime monitoring."),
]), sp(10)]

story += [hr(),
Paragraph("FloodWatch v2.1  ·  Data: GloFAS / Open-Meteo  ·  Stack: React + FastAPI  ·  Deploy: Vercel  ·  Cost: $0",
          S("FT", fontSize=8, fontName="Helvetica", textColor=MUTED, leading=11, alignment=TA_CENTER))]

doc.build(story)
print("PDF written to", OUT)