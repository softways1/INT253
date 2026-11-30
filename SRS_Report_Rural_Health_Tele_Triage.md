# Software Requirements Specification (SRS)

**Project Name:** Rural Health Tele-Triage: AI Priority Queue & Prescription OCR System  
**Document Type:** Software Requirements Specification (IEEE Std 830 Format)  
**Course Code:** `INT253`  
**Course Name:** Web Development in Python Using Django  
**Student Name:** Aman Kumar Singh *(Roll No. 03)*  
**Student Registration Number:** `12301704`  
**Prepared For:** Continuous Assessment 3 *(Spring 2025)*  

---

## Table of Contents

- [Revision History](#revision-history)
- [1. Introduction](#1-introduction)
  - [1.1 Purpose](#11-purpose)
  - [1.2 Scope](#12-scope)
  - [1.3 Definitions, Acronyms, and Abbreviations](#13-definitions-acronyms-and-abbreviations)
  - [1.4 References](#14-references)
  - [1.5 Overview](#15-overview)
- [2. General Description](#2-general-description)
  - [2.1 Product Perspective](#21-product-perspective)
  - [2.2 Product Functions](#22-product-functions)
  - [2.3 User Characteristics](#23-user-characteristics)
  - [2.4 General Constraints](#24-general-constraints)
  - [2.5 Assumptions and Dependencies](#25-assumptions-and-dependencies)
- [3. Specific Requirements](#3-specific-requirements)
  - [3.1 External Interface Requirements](#31-external-interface-requirements)
  - [3.2 Functional Requirements](#32-functional-requirements)
  - [3.5 Non-Functional Requirements](#35-non-functional-requirements)
  - [3.7 Design Constraints](#37-design-constraints)
  - [3.9 Other Requirements](#39-other-requirements)
- [4. Analysis Models](#4-analysis-models)
  - [4.1 Data Flow Diagrams (DFD)](#41-data-flow-diagrams-dfd)
- [5. GitHub Link](#5-github-link)
- [6. Deployed Link](#6-deployed-link)
- [7. Client Approval Proof](#7-client-approval-proof)
- [8. Client Location Proof](#8-client-location-proof)
- [9. Transaction ID Proof](#9-transaction-id-proof)
- [10. Email Acknowledgement](#10-email-acknowledgement)
- [11. GST No.](#11-gst-no)
- [A. Appendices](#a-appendices)
  - [A.1 Appendix 1 — Relational Database Schema](#a1-appendix-1--relational-database-schema)
  - [A.2 Appendix 2 — REST API & WebSocket Endpoints](#a2-appendix-2--rest-api--websocket-endpoints)

---

## Revision History

| Version | Date | Author | Description |
| :--- | :--- | :--- | :--- |
| 1.0 | Initial Build | Aman Kumar Singh | Core Django + Channels backend, OTP auth, priority scorer, Doctor/Nurse/Public views |
| 1.1 | UI Upgrade | Aman Kumar Singh | Migrated UI to React 18 + Vite SPA with consistent pink–blue frosted-glass theme |
| 1.2 | OCR & Wizard | Aman Kumar Singh | Integrated free OCR.space REST API (`OCREngine 2/1`) and 3-step Nurse intake wizard |
| 1.3 | AI MCQ & SRS | Aman Kumar Singh | Added Google Gemini dynamic 3-question MCQ follow-up before scoring & completed SRS |

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the complete functional, external interface, data, security, and non-functional requirements for the **Rural Health Tele-Triage: AI Priority Queue & Prescription OCR System** (`RuralHealth`).

It is prepared for **Continuous Assessment 3** and serves as the authoritative reference for academic evaluators, software engineers, clinic stakeholders, and QA testers to understand, build, verify, and maintain the system.

### 1.2 Scope
- **Software Product:** **Rural Health Tele-Triage** — a multi-tenant web application built on Python/Django, Django Channels (Daphne ASGI), React 18, SQLite, OCR.space, and Google Gemini AI.
- **What the System Will Do:**
  1. Authenticate clinic accounts using email, strong password validation, and 6-digit OTP verification (`EmailOTP`).
  2. Guide nurses through a 3-step patient check-in wizard (Vitals -> Complaints -> Prescription/Report Upload) with live physiological feedback.
  3. Extract printed/handwritten text from uploaded prescriptions and lab reports (`PNG`, `JPG`, `WEBP`, `PDF` up to 10 MB) using OCR.space, Gemini Vision fallback, and local Tesseract fallback.
  4. Generate 3 patient-tailored multiple-choice follow-up clarification questions (MCQs) via Google Gemini before finalizing triage prediction.
  5. Compute an objective `0–100` clinical urgency score (`P1 Critical`, `P2 Moderate`, `P3 Stable`) and sort the queue by priority tier first, then longest wait duration (`created_at`).
  6. Broadcast real-time queue and doctor presence (`In Clinic` / `Step Away`) updates over WebSockets to the Doctor Console and a privacy-safe Public Waiting Room TV Board.
- **What the System Will NOT Do:**
  1. It does **not** issue final medical diagnoses or prescribe medication autonomously; the clinical score only orders the waiting queue for the licensed physician.
  2. It does **not** fabricate synthetic symptoms or OCR text when an uploaded document is unreadable or offline.
  3. It does **not** expose patient vital signs, verbal notes, reasoning, or prescription images on public waiting-room screens.
- **Core Goals & Measurable Benefits:**
  - Ensure **100% preemption** of P1 Critical patients ahead of P2/P3 arrivals regardless of arrival time.
  - Eliminate manual OCR re-entry between intake preview and final submission via SHA-256 server-side caching.
  - Maintain uninterrupted triage scoring and MCQ generation even during external API outages via built-in autonomous clinical fallbacks.

### 1.3 Definitions, Acronyms, and Abbreviations

| Term / Acronym | Definition |
| :--- | :--- |
| **PHC / OPD** | Primary Health Center / Outpatient Department |
| **Triage** | Clinical process of prioritizing patients based on urgency of medical condition |
| **P1 / P2 / P3** | Priority 1 Critical (`70–100`), Priority 2 Moderate (`40–69`), Priority 3 Stable (`0–39`) |
| **OCR** | Optical Character Recognition (extracting machine-readable text from images/PDFs) |
| **LLM** | Large Language Model (Google Gemini API used for MCQs, clinical reasoning & scoring) |
| **MCQ** | Multiple-Choice Question generated dynamically prior to final acuity scoring |
| **OTP** | One-Time Password (6-digit email verification code with 5-minute TTL) |
| **ASGI / WS** | Asynchronous Server Gateway Interface (Daphne) / WebSocket real-time protocol |
| **CSRF / PII** | Cross-Site Request Forgery / Personally Identifiable (Medical) Information |

### 1.4 References
1. IEEE Std 830-1998, *IEEE Recommended Practice for Software Requirements Specifications*, IEEE Computer Society.
2. Django Software Foundation, *Django 6.x Documentation* (https://docs.djangoproject.com/).
3. Django Channels & Daphne, *ASGI WebSocket Documentation* (https://channels.readthedocs.io/).
4. React & Vite Documentation, *React 18 & Vite 6 Build System* (https://react.dev/, https://vite.dev/).
5. Google AI for Developers, *Gemini REST API (`generateContent`)* (https://ai.google.dev/).
6. OCR.space API Documentation, *Free OCR REST Service (`/parse/image`)* (https://ocr.space/ocrapi).

### 1.5 Overview
The remainder of this SRS is organized as follows:
- **Section 2 (General Description):** Describes product context, user roles, technical constraints, and assumptions.
- **Section 3 (Specific Requirements):** Details external interfaces, 6 core functional modules (with Inputs, Processing, Outputs, and Error Handling), measurable non-functional targets, and design constraints.
- **Section 4 (Analysis Models):** Presents Level-0 and Level-1 Data Flow Diagrams traceable to functional requirements.
- **Sections 5–11:** Captures repository, deployment, and assessment proof placeholders.
- **Appendix A:** Summarizes the relational SQLite schema and REST/WebSocket API endpoints.

---

## 2. General Description

### 2.1 Product Perspective
`RuralHealth` is a self-contained, zero-cost-infrastructure web platform designed to replace manual paper token books and unstructured clinic queues in government hospitals and rural Primary Health Centers. It bridges three connected stations inside a clinic—the **Nurse Intake Desk**, the **Physician Doctor Console**, and the **Public Waiting Room Display**—on top of a single unified Django + Daphne + SQLite deployment with React 18 SPA views.

### 2.2 Product Functions
1. **Multi-Clinic Account & OTP Management:** Hospital signup, PBKDF2 password hashing, 6-digit email OTP verification, login, and OTP-secured password reset.
2. **Guided 3-Step Nurse Intake Wizard:** Step 1 (Name + 4 Vitals with `+/-` steppers and live range gauges), Step 2 (Complaints & symptom chips), Step 3 (Drag-and-drop prescription/report upload).
3. **Multi-Engine OCR Service:** Automated image orientation/compression (`<950 KB` via Pillow) and text extraction via OCR.space (`OCREngine 2/1`), Gemini Vision, and local PyTesseract.
4. **Dynamic AI Follow-Up MCQs & Priority Scoring:** Pre-submission generation of 3 patient-specific clarification MCQs and final `0–100` acuity prediction (`P1`/`P2`/`P3`) with risk factors.
5. **Doctor Console & Presence Sync:** Urgency-sorted queue, audible P1 arrival alerts, zoomable slip viewer + OCR text, consultation status transitions, and `In Clinic / Step Away` broadcast.
6. **Public TV Queue Board:** Shareable zero-login clinic URL (`/public/<token>/`) showing call order, wait time, doctor presence, and optional `Token Only` privacy toggle.

### 2.3 User Characteristics

| User Role | Responsibilities & Technical Profile |
| :--- | :--- |
| **Clinic Nurse / Paramedic** | Enters patient vitals, verbal complaints, and uploads smartphone/scanner photos of slips; answers 3 quick tap MCQs; requires large touch targets (`>=44px`) and minimal typing. |
| **Attending Doctor / Physician** | Reviews prioritized patients, inspects original prescriptions beside OCR transcripts and AI reasoning, triggers consultation/discharge updates, and toggles availability. |
| **Patients & Families (Public Board)** | View-only consumers watching the waiting-room TV; zero login; need clear priority badges, estimated doctor return info, and strict privacy protection. |
| **Clinic Administrator / Developer** | Registers the hospital account, configures `.env` keys (`GEMINI_API_KEY`, `OCR_SPACE_API_KEY`, SMTP), and optionally inspects `/admin/`. |

### 2.4 General Constraints
- **File Upload Limits:** Individual prescription/report uploads are limited to **10 MB** (`MAX_FILE_SIZE_BYTES`), and total request size is capped at **50 MB**.
- **OCR.space Free Tier Cap:** Free OCR.space requests enforce a **1024 KB (1 MB)** file cap and rate limits on the shared `helloworld` demo key (overridable in `.env`).
- **Database & Channel Layer:** Default configuration uses local **SQLite (`db.sqlite3`)** and **In-Memory Channels/Cache**, optimized for single-server clinic deployment without requiring external Redis/PostgreSQL setup.
- **Browser Capability:** Requires modern HTML5 browsers supporting ES Modules, Fetch/XHR, and WebSockets.

### 2.5 Assumptions and Dependencies
- Staff devices have modern browsers (Chrome, Edge, Firefox, Safari) with JavaScript enabled.
- External cloud services (**OCR.space** `api.ocr.space` and **Google Gemini** `generativelanguage.googleapis.com`) are reachable over HTTPS when internet is available; otherwise autonomous offline fallbacks activate automatically.
- Python 3.x and Node.js/Vite (for frontend asset compilation into `static/react/assets/main.js`) are installed in the build environment.

---

## 3. Specific Requirements

### 3.1 External Interface Requirements

#### 3.1.1 User Interfaces
- **SPA Shell (`templates/react_app.html`):** Serves the bundled React 18 application (`static/react/assets/main.js`) over Tailwind CSS and `static/css/tokens.css` + `static/css/app.css`.
- **Routes:**
  - Public: `/` (Landing), `/priority-rules/` (Rules & FAQ), `/public/<token>/` (TV Board).
  - Auth: `/signin/`, `/signup/`, `/verify-otp/`, `/forgot-password/`, `/reset-otp/`, `/reset-password/`.
  - Protected Clinic Staff: `/nurse/` (3-step wizard + MCQ modal), `/doctor/` (Physician Console), `/public/` (Authenticated TV preview).
- **Accessibility:** Keyboard-navigable forms, `aria-live` status regions, color + icon + text status chips (WCAG AA contrast), and `>=44px` mobile/tablet stepper targets.

#### 3.1.2 Hardware Interfaces
- Standard clinic desktop/laptop workstations, Android/iPad nursing tablets, or smartphones (`390px`, `1024px`, `1440px` responsive layouts).
- Smartphone camera / flatbed scanner for capturing prescriptions (`PNG`, `JPG`, `WEBP`, `PDF`).
- Wall-mounted Waiting Room TV or monitor connected to the clinic's `/public/<token>/` URL.

#### 3.1.3 Software Interfaces
- **SQLite 3 via Django ORM (`db.sqlite3`):** Persistent relational storage for users, OTPs, doctor status, patient records, and Base64 document payloads.
- **OCR.space REST API (`https://api.ocr.space/parse/image`):** Primary OCR service via HTTPS `POST` multipart form upload.
- **Google Gemini REST API (`generativelanguage.googleapis.com/v1beta/models/*`):** Generates dynamic clinical follow-up MCQs, evaluates triage acuity JSON, and provides Vision OCR fallback.
- **Pillow (`PIL`) & PyTesseract:** In-memory EXIF correction, format conversion, compression, and optional local OCR.
- **Email Backend:** Django Console backend (development) or configurable SMTP (`EMAIL_HOST`, port `587`, TLS) for OTP delivery.

#### 3.1.4 Communications Interfaces
- **HTTP/HTTPS REST (`JSON` & `multipart/form-data`):** Protected by `CsrfViewMiddleware` (`X-CSRFToken` header from `csrftoken` cookie) and `HttpOnly` session cookies (`SameSite=Lax`).
- **WebSockets (`ws://` / `wss://` via Daphne ASGI):** Real-time channels at `ws/triage/` (staff) and `ws/triage/<token>/` (public TV), auto-reconnecting with exponential backoff.
- **TLS Verification:** Strict certificate verification via `certifi` with automatic Windows OS Root CA trust fallback (`ssl.create_default_context()`).

---

### 3.2 Functional Requirements

#### 3.2.1 FR-1: Clinic Registration, OTP Verification & Authentication
- **3.2.1.1 Introduction:** Secures access so only verified clinic accounts can register or view patient records.
- **3.2.1.2 Inputs:** Email address, optional hospital name, password (min 8 chars, non-common), and 6-digit OTP code.
- **3.2.1.3 Processing:** Creates inactive/unverified `HospitalUser`, hashes a random 6-digit OTP (`EmailOTP.create_for_user`, 5-minute TTL, invalidating older OTPs), delivers OTP via configured email backend, enforces rate limits via Django cache, and activates `is_email_verified=True` upon valid verification (`VerifiedAdminMiddleware` guards routes). Same OTP flow supports password reset.
- **3.2.1.4 Outputs:** Authenticated session cookie redirecting verified staff to `/doctor/` and unique `public_queue_token` generated per hospital.
- **3.2.1.5 Error Handling:** Rejects invalid/expired/used OTPs with remaining-attempt counts (locks after 5 wrong tries); returns `401`/`403` JSON or redirects unverified users to `/verify-otp/`.

#### 3.2.2 FR-2: Guided 3-Step Nurse Station Patient Intake
- **3.2.2.1 Introduction:** Captures structured patient vitals, verbal symptoms, and medical slips sequentially (`Step 1 -> Step 2 -> Step 3`).
- **3.2.2.2 Inputs:** `patientName`, `heartRate` (BPM), `temperatureF` (°F), `systolicBP` (mmHg), `diastolicBP` (mmHg), symptom chips/notes (`patientVerbalNotes`), and up to 10 uploaded files (`recordImages`).
- **3.2.2.3 Processing:** Validates Step 1 required fields and numeric ranges before unlocking **Continue →**; displays real-time range gauges (`Normal`, `Low`, `High`, `Critical`) and updates the sticky **Live Intake Check** progress ring (`0/5` to `5/5`). Pressing **Fill Normal Vitals** populates adult baseline values (`76`, `98.6`, `120`, `80`).
- **3.2.2.4 Outputs:** Structured `FormData` payload ready for OCR and AI clarification.
- **3.2.2.5 Error Handling:** Blocks Step 1 advancement on missing/non-numeric vitals with inline red validation text and toast notifications; rejects unsupported file types (`400`) or files `>10 MB`.

#### 3.2.3 FR-3: Multi-Engine Prescription & Report OCR Digitization
- **3.2.3.1 Introduction:** Extracts readable text from uploaded medical slips without fabricating synthetic symptoms.
- **3.2.3.2 Inputs:** Uploaded file buffer (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`) and MIME type.
- **3.2.3.3 Processing:** Checks SHA-256 `LocMemCache` (`ocr_cache:<user_id>:<hash>`, 600s TTL). On miss, `_prepare_payload_for_ocr_space()` auto-rotates EXIF photos, flattens alpha channels, converts WEBP to PNG/JPEG, and compresses oversized images `<950 KB`. Calls OCR.space (`OCREngine=2`, fallback `OCREngine=1`), then falls back to Gemini Vision or PyTesseract if needed.
- **3.2.3.4 Outputs:** `{'text': str, 'engine': str}` stored alongside the original Base64 `data_url` in `PatientDocument`.
- **3.2.3.5 Error Handling:** On SSL `certifi` chain errors on Windows, retries cleanly using OS system root certificates (`ssl.create_default_context()`). If all OCR engines fail or detect no text, returns empty string (`ocr_unavailable` / `no_text_detected`) cleanly.

#### 3.2.4 FR-4: Dynamic AI Follow-Up MCQs & Clinical Acuity Scoring
- **3.2.4.1 Introduction:** Improves triage prediction accuracy by asking 3 tailored clinical MCQs before saving final priority.
- **3.2.4.2 Inputs:** Patient vitals, verbal complaints, OCR transcripts, and selected MCQ answers (`followUpAnswers`).
- **3.2.4.3 Processing:** On submission, `POST /api/triage/follow-up-questions` calls Google Gemini (`gemini-3.5-flash-lite` / `3.8-flash`) to generate 3 patient-specific MCQs displayed in `FollowUpMcqModal`. Nurse taps answers (or selects **Skip & Submit Now**). `POST /api/triage/upload` merges verbal notes, OCR text, and `[AI FOLLOW-UP CLARIFICATION (MCQ)]` and invokes `calculate_triage_score()`.
- **3.2.4.4 Outputs:** Validated integer `triageScore` (`0–100`), `priorityLevel` (`Critical` >=70, `Moderate` 40–69, `Stable` <40), `clinicalReasoning`, `riskFactors`, and persisted `PatientRecord` ordered by `(priority_rank, created_at, -triage_score)`.
- **3.2.4.5 Error Handling:** Automatically switches to deterministic clinical fallbacks (`generate_followup_mcqs_fallback` and `evaluate_clinical_acuity_fallback`) if Gemini API key is missing, rate-limited (`503`), or unreachable.

#### 3.2.5 FR-5: Doctor Console & Presence Management
- **3.2.5.1 Introduction:** Gives the attending physician real-time control over prioritized consultations and clinic status.
- **3.2.5.2 Inputs:** Queue filter tabs (`Waiting`, `In Treatment`, `Discharged`, `All`), search query, consultation actions (`PATCH`), delete/clear actions (`DELETE`), and presence modal (`inClinic`, `reason`, `expectedReturn`).
- **3.2.5.3 Processing:** Scopes all ORM queries strictly to `hospital=request.user`; triggers audible Web Audio chime and critical banner when a new `triageScore >= 70` arrives; cascades deletion to attached `PatientDocument` rows.
- **3.2.5.4 Outputs:** Updated queue order, side-by-side zoomed prescription images with OCR transcripts, and real-time WebSocket broadcasts (`queue_updated`, `queue_cleared`, `doctor_status_updated`).
- **3.2.5.5 Error Handling:** Returns `404` for non-existent or cross-hospital patient IDs and `400` for invalid status values.

#### 3.2.6 FR-6: Privacy-Preserving Public Waiting-Room Board
- **3.2.6.1 Introduction:** Displays live waiting queue status on TV monitors without exposing sensitive medical data.
- **3.2.6.2 Inputs:** Clinic `public_queue_token` URL parameter and optional staff `Show Token Only` / `Fullscreen` UI toggles.
- **3.2.6.3 Processing:** Resolves hospital account via `public_queue_token`; filters payload strictly through `PatientRecord.to_public_dict()` and `TriageConsumer.triage_broadcast()` so vitals, verbal notes, reasoning, and documents are never transmitted to public clients.
- **3.2.6.4 Outputs:** Live ordered waiting list, active consultation count, doctor `In Clinic` / `Away` banner with expected return time, and optional masked token codes (`PT-101`).
- **3.2.6.5 Error Handling:** Returns HTTP `404` / WebSocket close code `4404` for invalid or inactive hospital tokens; falls back to 30-second HTTP polling if WebSocket drops.

---

### 3.5 Non-Functional Requirements

#### 3.5.1 Performance
- Local database queue reads (`GET /api/triage/queue`) and status updates (`PATCH`) shall complete in **< 250 ms** for up to 500 active patient records per clinic via composite indexing on `(hospital, status, created_at)`.
- Reusing cached SHA-256 OCR results between MCQ generation and final submit shall avoid duplicate external OCR latency (**0 ms** extra OCR wait on final submit).

#### 3.5.2 Reliability
- **100%** of patient submissions must still be scored and queued even when Google Gemini API or OCR.space is offline or returns `503`, via autonomous rule-based clinical and MCQ fallback engines.
- **0%** tolerance for fabricated medical symptoms on failed or blank OCR uploads.

#### 3.5.3 Availability
- WebSocket clients (`useTriageSocket`) must automatically reconnect upon disconnect and fall back to periodic HTTP queue refresh (`30s` interval) so Waiting Room TVs remain up-to-date without manual intervention.

#### 3.5.4 Security
- **100%** of mutating endpoints (`POST`, `PATCH`, `DELETE`) must enforce CSRF token validation and verified clinic authentication (`verified_login_required`).
- Passwords and 6-digit OTPs must be stored exclusively as cryptographic hashes (`make_password` / `check_password`); OTPs expire after **5 minutes** and lock after **5 failed attempts**.
- **Strict Tenant Isolation:** Cross-hospital patient lookup or modification must return `404` with zero cross-clinic data leakage.

#### 3.5.5 Maintainability
- Modular Django app separation (`accounts` vs `triage`, dedicated `services/ocr_service.py` and `services/gemini_scorer.py`) and reusable React UI primitives (`VitalCard`, `StatusChip`, `RangeGauge`, `StepperHeader`, `FollowUpMcqModal`) allow independent updates and unit testing (`20` automated Django tests).

#### 3.5.6 Portability
- Built with cross-platform Python 3, SQLite (`db.sqlite3`), In-Memory Channels, and browser-standard React SPA, allowing deployment on Windows, Linux, or cloud PaaS hosts without mandatory external Redis/C-compiler services.

### 3.7 Design Constraints
- Frontend UI must preserve consistent frosted-glass pink–blue–lavender tokens (`tokens.css` / `app.css`), `Inter` / `Space Grotesk` / `JetBrains Mono` typography, and responsive `390px` / `1024px` / `1440px` breakpoints.
- Patient documents are stored as Base64 `data_url` strings inside SQLite (`PatientDocument`) to keep deployment zero-config (no separate media volume required for clinic prototypes).

### 3.9 Other Requirements
- **Clinical Disclaimer Requirement:** The system is an operational triage-ordering aid and decision-support tool; final clinical diagnosis, triage override, and treatment decisions always remain solely with the attending physician.

---

## 4. Analysis Models

### 4.1 Data Flow Diagrams (DFD)

#### Level 0 — Context Diagram

```mermaid
flowchart LR
    Nurse["Clinic Nurse"] -->|"Vitals, Symptoms, Slips & MCQ Answers"| Sys["RuralHealth Tele-Triage System"]
    Doctor["Attending Doctor"] -->|"Consultation Status & Presence Updates"| Sys
    Sys -->|"AI MCQs, Live Gauges & Queue Confirmation"| Nurse
    Sys -->|"Priority Queue, OCR Text, Zoomed Slips & Chimes"| Doctor
    Sys -->|"Privacy-Safe Token Queue & Doctor Status"| PublicTV["Public Waiting Room TV"]
    Sys <-->|"Prescription Image / PDF"| OCR["OCR.space / Gemini Vision"]
    Sys <-->|"Clinical Data & Schema Prompt"| Gemini["Google Gemini LLM"]
```

*Narrative:* At Level 0, the **Nurse** feeds raw clinical intake data into `RuralHealth`, which interfaces with **OCR.space** (prescription digitization) and **Google Gemini** (MCQ clarification and `0–100` priority scoring), then routes full clinical records to the **Doctor** and stripped, privacy-safe queue data to the **Public Waiting Room TV**.

#### Level 1 — Functional Data Flow Diagram (Traceable to FR-1 through FR-6)

```mermaid
flowchart TD
    U["Clinic Staff"] -->|"Credentials & 6-Digit OTP"| P1["1.0 Auth & OTP Verification (FR-1)"]
    P1 <-->|"HospitalUser / EmailOTP"| D1[("DB: Auth Tables")]

    U -->|"Vitals, Symptoms & Slip Files"| P2["2.0 3-Step Intake & Validation (FR-2)"]
    P2 -->|"Image / PDF Bytes"| P3["3.0 Multi-Engine OCR + SHA-256 Cache (FR-3)"]
    P3 <-->|"HTTPS Multipart"| ExtOCR["OCR.space / Gemini Vision"]
    P3 -->|"Cached OCR Transcript"| P4["4.0 AI MCQ & Clinical Scorer (FR-4)"]
    P4 <-->|"Clinical JSON"| ExtLLM["Google Gemini LLM"]
    P4 -->|"PatientRecord + PatientDocument"| D2[("DB: Patient & Doc Tables")]

    D2 -->|"Priority Ordered Queue"| P5["5.0 Doctor Console & Status Manager (FR-5)"]
    P5 -->|"Updated Status / Presence"| D2
    P5 -->|"Broadcast Event"| WS["Channels Group: triage_hospital_id"]
    WS -->|"Full Record Update"| P5
    WS -->|"Privacy-Filtered Payload (to_public_dict)"| P6["6.0 Public TV Waiting Board (FR-6)"]
```

*Narrative:* Process `1.0` verifies hospital staff before granting access to `2.0` (3-step intake). Uploaded files pass through `3.0` (OCR extraction with SHA-256 deduplication cache) into `4.0` (dynamic Gemini MCQ generation and final priority scoring), saving to `D2` (`PatientRecord` and `PatientDocument`). Process `5.0` enables physician review and triggers WebSocket broadcasts (`triage_hospital_<id>`) that simultaneously refresh Doctor screens and privacy-filtered Public TV boards (`6.0`).

---

## 5. GitHub Link
- **Repository URL:** [https://github.com/softways1/INT253](https://github.com/softways1/INT253) (`https://github.com/softways1/INT253.git`)

## 6. Deployed Link
- **Local Execution URL:** `http://127.0.0.1:8000/` *(Verified active locally via Django/Daphne ASGI server)*
- **Cloud / Public Deployed URL:** `[Insert Public Deployed URL here if hosted on Render / Railway / PythonAnywhere / AWS]`

## 7. Client Approval Proof
- `[Attach signed client/clinic approval letter, faculty sign-off, or mark N/A for academic assessment]`

## 8. Client Location Proof
- `[Attach target PHC / clinic address details or geotagged visit photo if applicable]`

## 9. Transaction ID Proof
- **Status:** `$0 / Free-Tier & Open-Source Stack` *(Built using Django, React, SQLite, free OCR.space `helloworld` / personal free tier, and Google Gemini free tier — no paid software transactions incurred. Insert hosting/domain Transaction ID here if purchased.)*

## 10. Email Acknowledgement
- `[Attach email acknowledgement screenshot from clinic client or project guide here]`

## 11. GST No.
- `[Insert Client / Organization GST No. if applicable, or "Not Applicable — Academic Continuous Assessment 3 Project"]`

---

## A. Appendices

### A.1 Appendix 1 — Relational Database Schema

| Table Name (`db.sqlite3`) | Key Columns & Relationships |
| :--- | :--- |
| **`accounts_hospitaluser`** | `id` (PK), `email` (Unique), `hospital_name`, `public_queue_token` (Unique), `is_email_verified`, `password` (PBKDF2), `date_joined` |
| **`accounts_emailotp`** | `id` (PK), `user_id` (FK -> HospitalUser), `code_hash`, `purpose` (`signup`/`reset`), `expires_at`, `attempts`, `is_used` |
| **`accounts_demorequest`** | `id` (PK), `email`, `created_at` |
| **`triage_doctorclinicstatus`** | `id` (PK), `hospital_id` (1:1 -> HospitalUser), `in_clinic`, `reason`, `expected_return`, `updated_at` |
| **`triage_patientrecord`** | `id` (PK), `hospital_id` (FK -> HospitalUser), `patient_name`, `heart_rate`, `systolic_bp`, `diastolic_bp`, `temperature_f`, `raw_medical_notes`, `patient_verbal_notes`, `report_count`, `triage_score`, `priority_level`, `clinical_reasoning`, `risk_factors`, `scoring_engine`, `status`, `created_at` |
| **`triage_patientdocument`** | `id` (PK), `patient_id` (FK CASCADE -> PatientRecord), `file_name`, `content_type`, `data_url` (Base64), `ocr_text`, `file_size`, `created_at` |

### A.2 Appendix 2 — REST API & WebSocket Endpoints

| Endpoint | Method | Access Level | Description |
| :--- | :--- | :--- | :--- |
| `/signup/`, `/verify-otp/`, `/signin/`, `/logout/` | `GET / POST` | Public / Session | Hospital staff registration, OTP verification, and authentication |
| `/forgot-password/`, `/reset-otp/`, `/reset-password/` | `GET / POST` | Public / Session | OTP-based clinic password recovery |
| `/api/auth/session`, `/api/demo-request` | `GET / POST` | Public / Session | Returns current verified user state or saves landing demo inquiry |
| `/api/triage/follow-up-questions` | `POST` | Verified Staff | Extracts cached OCR and returns 3 tailored Gemini/fallback MCQs |
| `/api/triage/upload` | `POST` | Verified Staff | Persists intake + documents + MCQ answers, runs scorer, broadcasts |
| `/api/triage/queue` | `GET` | Staff / Token | Returns priority-ordered queue (`to_public_dict()` for token calls) |
| `/api/triage/patients/<id>/status` | `PATCH / POST` | Verified Staff | Updates patient status (`Waiting` / `In Treatment` / `Discharged`) |
| `/api/triage/patients/<id>`, `/api/triage/clear` | `DELETE / POST` | Verified Staff | Deletes a single patient (CASCADE slips) or clears clinic queue |
| `/api/triage/seed` | `POST` | Verified Staff | Seeds 3 sample patients with SVG prescription slip |
| `/api/triage/doctor-status` | `GET / POST` | Staff / Token `GET` | Reads or updates Doctor `In Clinic` / `Step Away` status |
| `/ws/triage/`, `/ws/triage/<token>/` | `WebSocket` | Staff / Token | Real-time broadcast of `queue_updated`, `queue_cleared`, `doctor_status_updated` |
