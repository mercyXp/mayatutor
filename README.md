# MayaTutor

MayaTutor helps students who already passed a language course and are now stuck on the **second language problem**: the jargon of a degree taught in that language.

A Zambian student can finish an eight-month Russian prep course and still not follow a cardiology lecture. The words that block them are not “hello” and “because”. They are *миокард*, *градиент*, *производная* — terms a general language app will not teach, and a translation that hides the original word will not help them pass an oral exam.

MayaTutor is an academic companion for that gap. It is not a general language-learning app.

## Who it is for

International and foreign-language-track students in a specific program (medicine, computer science, mathematics, engineering, and similar), especially in the first years, when lectures, slides, and oral exams arrive faster than the technical vocabulary.

## What it does

The learner sets a profile once: **study language** (the language of the degree), **explanation language**, **program**, **year**, and **current course**. That profile is stored in the browser and added to every Gemini prompt, along with the personal glossary, so translations stay consistent.

| Mode | What the student gets |
| --- | --- |
| **Learning Stream** | Summary, concept map, translation, quiz, or flashcards from text, a URL, PDF, image, audio, or video. Summaries and translations stream in as they are written. Saved glossary terms are highlighted. |
| **Jargon Breakdown** | A structured table from a lecture PDF, slide, textbook photo, or pasted passage: term in the study language, pronunciation, meaning, plain explanation, source sentence, page reference, and a confidence flag. Selected rows save into the glossary. |
| **Glossary** | A bilingual course glossary. Search, filter by course, edit, mark verified, add a term by hand, and export CSV. Stored locally. |
| **Review** | Spaced repetition (SM-2) of saved terms. Again returns in about 10 minutes; Hard, Good, and Easy schedule later reviews. Pronunciation uses the browser voice, then Gemini speech if that language is not installed. |
| **Record Lecture** | Live transcript plus a translation that is sent in sentence-sized chunks, so the translation pane does not wait for the model to finish speaking. |
| **Read Mode** | Reading coach over pasted text or a file. |
| **Shadow Tutor** | Chat, or a live session, over uploaded course files. |
| **Exam Prep** | Oral exam from a question paper and answer key. |
| **Research** | Cited search grounded in the student’s program. |

Jargon can also be extracted from a summary, a translation, or a finished lecture transcript and saved into the current course.

## Tech stack

- [Vite](https://vitejs.dev/) 6, React 19, TypeScript
- [Google Gemini](https://ai.google.dev/gemini-api/docs) via `@google/genai` (text, JSON schema output, speech, and the Live API)
- Tailwind CSS (loaded in the page; no separate CSS build)
- `localStorage` for the profile, glossary, review schedule, and Shadow Tutor history. There is no backend.

Models used by the current AI Studio export:

- `gemini-3-flash-preview` for text, JSON, and transcription
- `gemini-2.5-flash-preview-tts` for speech when the browser has no voice
- `gemini-2.5-flash-native-audio-preview-12-2025` for live lecture, tutor, reading, and exam sessions

## Architecture

```text
index.tsx
  LearnerProfileProvider          profile in localStorage, synced into prompts
  App
    Sidebar                       modes
    Learning Stream / Lecture / Read / Tutor / Exam / Research
    Jargon Breakdown / Glossary / Review / Profile

services/gemini.ts                one client, profile + glossary prepended to instructions
lib/profileStore.ts               mayatutor.profile.v1
lib/glossaryStore.ts              mayatutor.glossary.v1
lib/sm2.ts                        review scheduling
lib/chunks.ts                     stable lecture fragments for translation
lib/highlight.ts                  glossary matches in study or explanation language
```

Lecture translation does not wait for the Live model’s spoken reply. The Live session is asked to transcribe. Each time the transcript reaches a sentence boundary (or about 320 characters without one), that fragment is translated with a normal Gemini request and appended. Later fragments wait in a queue so requests stay in order.

Jargon Breakdown asks Gemini for a JSON array that matches the table columns. Confidence is `high` when the source states the meaning, `medium` when it is inferred, and `low` when the model is unsure.

Review uses SM-2 intervals (1 day, then 6 days, then interval × ease) with a shorter path for Again and Hard so a missed term comes back in the same session.

## Run it locally

Requirements: Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local
# put your Gemini API key in .env.local
npm run dev
```

Open the URL Vite prints (port 3000 by default, or `$PORT` when that variable is set). The dev server binds to `0.0.0.0`.

```bash
npm run build    # typecheck, then production bundle
npm run preview  # serve the production bundle
```

Profile, glossary, CSV export, and review work without a key. Anything that calls Gemini shows a specific error when the key is missing, rejected, rate-limited, or the file is too large.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For Gemini features | Read by Vite at dev/build time and inlined for the browser. Create one at [Google AI Studio](https://aistudio.google.com/apikey). |
| `VITE_GEMINI_API_KEY` | No | Alias used when `GEMINI_API_KEY` is unset. |
| `PORT` | No | Dev and preview port. Defaults to 3000. |

Copy `.env.example` to `.env.local`. `.env.local` is gitignored. Restart `npm run dev` after changing it.

MayaTutor calls Gemini **from the browser**. The key is part of the frontend bundle. Use a key you can restrict or rotate, and do not commit it.

## Limits and notes

- PDF, images, audio, video, and plain text are accepted. PowerPoint and Word files are rejected with a message to export PDF or paste the text. Each file must be under 18 MB. Very long text files are clipped before they are sent.
- Live lecture, live tutor, read-aloud, and the oral exam need microphone permission. The lecture view keeps the screen awake while recording.
- Glossary highlighting matches saved terms and meanings on word boundaries, including Cyrillic and other letters, and skips very short glosses.
- Data stays in this browser. Export CSV if you want a copy. Clearing site data clears the glossary and review schedule.
- Styles load from the Tailwind CDN, so the page needs network access for layout as well as for Gemini.

## Project origin

Built by Mercy ([mercyXp](https://github.com/mercyXp)) for the ML Empowerment Build Challenge 4.0. The first version was exported from Google AI Studio. This repository is that app, wired to environment variables, with the jargon profile, breakdown, glossary, and review loop added on top.
