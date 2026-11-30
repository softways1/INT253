# Rural Clinic Tele-Triage & OCR Records System (Django Edition)

A real-time medical triage platform engineered with **Python**, **Django 6**, **Django Channels (ASGI / Daphne)**, **Django ORM (SQLite)**, **pytesseract**, and **Tailwind CSS**.

Designed specifically for resource-constrained rural clinics and emergency departments, this system replaces traditional FIFO (First-In, First-Out) waitlists with an **Autonomous Acuity Preemption Engine**. Patients are dynamically evaluated via vital signs and medical notes scanned through OCR, immediately repositioning critical patients to the top of the doctor's dashboard in real time.

---

## Key Architecture & Highlights

- **Full-Stack Django MVT + ASGI**: Single unified Django server (`python manage.py runserver`) powered by Daphne ASGI, serving the clinical UI, REST API endpoints, Django Admin, and live WebSockets with zero Node.js dependencies.
- **Dynamic Triage Scoring (0 - 100)**: Evaluates physiological vitals, verbal complaints, and scanned report transcripts via Google Gemini LLM (`triage/services/gemini_scorer.py`), with an autonomous clinical acuity fallback when offline.
- **Real-Time WebSocket Reordering**: Instant bi-directional updates via Django Channels (`ws://<host>/ws/triage/`) broadcast `queue_updated`, `queue_cleared`, and `doctor_status_updated` events across the Doctor Console, Nurse Station, and Public Waiting Room Board.
- **Optical Character Recognition (OCR) Pipeline**: Processes uploaded prescriptions and lab reports in memory via `pytesseract` + `Pillow` (with Gemini Vision OCR fallback and clinical fallback).
- **Zero-Config Persistent Database**: Uses Django ORM with SQLite (`db.sqlite3`) out of the box, with full Django Admin inspection at `/admin/`.

---

## Project Structure

```text
djjango project/
├── manage.py
├── requirements.txt
├── .env
├── .env.example
├── README.md
├── teletriage_project/
│   ├── __init__.py
│   ├── settings.py               # Django + Channels + SQLite configuration
│   ├── urls.py                   # Root URL routing
│   ├── asgi.py                   # ASGI ProtocolTypeRouter (HTTP + WebSocket)
│   └── wsgi.py
└── triage/
    ├── admin.py                  # Django Admin registration
    ├── apps.py
    ├── consumers.py              # Django Channels WebSocket consumer
    ├── models.py                 # PatientRecord, PatientDocument, DoctorClinicStatus
    ├── routing.py                # WebSocket URL routing (/ws/triage/)
    ├── tests.py                  # Automated unit & integration tests
    ├── urls.py                   # UI & REST API routes
    ├── views.py                  # Views, API endpoints & WebSocket broadcasts
    ├── services/
    │   ├── gemini_scorer.py      # Google Gemini LLM scorer & clinical fallback
    │   └── ocr_service.py        # pytesseract / Pillow OCR pipeline
    ├── templates/triage/
    │   └── index.html            # Public Queue, Nurse Station & Doctor Console UI
    └── static/triage/
        ├── css/styles.css
        └── js/app.js             # WebSocket client & reactive clinical UI
```

---

## Quick Start Guide

### 1. Prerequisites
- **Python 3.10+** and `pip`
- *(Optional)* Local [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) binary for on-device image OCR
- *(Optional)* `GEMINI_API_KEY` in `.env` for live Google Gemini LLM scoring

### 2. Install Dependencies & Initialize Database

```bash
pip install -r requirements.txt
python manage.py migrate
```

### 3. Run the Server

```bash
python manage.py runserver
```

Open your browser at **`http://127.0.0.1:8000/`**:
- **`/`** or **`/doctor/`** — Doctor Clinical Triage Console
- **`/nurse/`** — Nurse Intake & Registration Terminal
- **`/public/`** — Public Waiting Room Queue Board
- **`/admin/`** — Django Admin Interface

### 4. Run Automated Tests

```bash
python manage.py test
```
