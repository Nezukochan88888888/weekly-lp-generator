DEPED LESSON PLAN GENERATOR (KINDER - GRADE 12)
FINAL IMPLEMENTATION BLUEPRINT (DAILY & WEEKLY)

1. CORE CONCEPT
- Type: Bring-Your-Own-Key (BYOK) Web Application
- Cost: Zero server or API costs (each teacher uses their own free Google Gemini API quota)
- Privacy: API keys and school details are stored locally in the user's browser (localStorage)
- Distribution: Shareable via a free public link (GitHub Pages / Vercel) or as a standalone single .html file

2. SUPPORTED LEVELS, SCHEDULES & FORMATS
- Grade Levels: Kindergarten, Elementary (Grades 1-6), Junior High School (Grades 7-10), Senior High School (Grades 11-12: Academic, TVL, Sports, Arts & Design)
- Schedule Mode:
  * Single-Day Lesson Plan (1-Day Detailed / Session Block)
  * Full Weekly Lesson Plan (Monday - Friday 5-Day Matrix)
- Lesson Templates:
  * ILAW Framework (Intentions, Learning Experience, Assessment, Ways Forward - Daily or Weekly Matrix)
  * MATATAG / DO 42 DLL (5-Day Daily Lesson Log)
  * MATATAG / DO 42 DLP (Detailed Lesson Plan)
  * 4As Format (Activity, Analysis, Abstraction, Application)
- Languages: English, Filipino, plus optional local context (e.g., Sinugbuanong Binisaya / local community examples)
- Built-in Features: Optional 5-item formative quiz with answer key, on-screen editable preview, and automatic Declaration of AI Use note

3. TECHNICAL STACK
- Frontend UI: Single HTML file + Tailwind CSS (via CDN) + Vanilla JavaScript
- AI Engine: Google Gemini REST API (gemini-2.5-flash) using Structured JSON Output (responseSchema)
- Document Export: docx.js (via CDN) to generate editable Word (.docx) files (Portrait for Daily DLPs, Landscape for Weekly DLL/ILAW Matrices)
- Free Hosting: GitHub Pages, Vercel, or Netlify

4. STEP-BY-STEP BUILD ROADMAP

Step 1: Teacher Onboarding & API Key Setup
- Build a collapsible "Gemini API Key Setup" panel at the top of the page.
- Include a 3-step guide:
  1. Open Google AI Studio using a personal Gmail account (remind teachers that @deped.gov.ph accounts often restrict AI Studio access).
  2. Click "Create API Key" and copy the key.
  3. Paste the key into the app (saved in localStorage) and click "Save / Test Connection".

Step 2: Smart Input Form (All Levels + Daily/Weekly Toggle)
- Header Metadata (auto-saved in browser): Region, Division, School Name, Teacher Name, Quarter, Week/Date.
- Level & Subject: Grade Level dropdown (Kinder to Grade 12), Subject/Learning Area text field, and Language toggle (English / Filipino).
- Schedule & Format Selector: Choose 1-Day vs. Weekly (Mon-Fri), then select ILAW, DLL, DLP, or 4As.
- Lesson Core: Learning Competency (with code), Topic Title (or Mon-Fri subtopics), and Classroom Context box (e.g., "No projector, chalk-and-board only, 45 students").

Step 3: AI Prompting & Structured JSON Output
- Configure Gemini system instructions to adapt automatically by grade level and pacing:
  * Kindergarten: Play-based blocks of time, songs/rhymes, developmental domains.
  * Grades 1-10: Aligned with MATATAG / K-12 curriculum standards and age-appropriate scaffolding.
  * Grades 11-12: SHS track relevance and higher-order performance tasks.
  * Weekly Pacing: Distributes concepts across Monday-Friday (Introduction -> Guided Practice -> Application -> Friday Assessment/Remediation).
- Enforce strict JSON schema output so every section and day lands in the exact right table cell.

Step 4: Live Editor & Word (.docx) Export
- Display the generated lesson plan in clean, editable HTML tables on screen so teachers can refine text before downloading.
- Map the final content into docx.js to export a print-ready .docx file (automatically switching to Landscape layout for 5-day weekly logs) with standard DepEd headers and Prepared by / Checked by signature lines.

Step 5: Pilot Testing & Public Launch
- Test with 2-3 teachers across Elementary, JHS, and SHS to verify table formatting and printing on A4/Folio paper.
- Deploy for free on Vercel or GitHub Pages.
- Record a 1-minute screen demo showing teachers how to get their free Gemini key and export their first .docx file.
Probably we can just do it right there 