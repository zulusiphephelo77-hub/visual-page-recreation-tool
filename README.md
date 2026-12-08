# Folio exam tutor

The homepage is a subject-independent exam tutor. Upload documents individually or organise them in folders. Open a document or folder for source-based chat and a reader. The Teach tab opens the module directly. Each workspace keeps its own course, drafts, submission history and results. A new library starts empty. Create your own subject or import a study pack. Previous built-in statistics courses remain available through the optional recovery archive.

Answers, source files and results are saved in the current browser. **Backup Answers** copies all parts, including unfinished ones. **Submit Answers for Marking** sends a snapshot to the site's study conversation. The built-in SDS600 course, both mock papers and imported study packs run locally without an AI credential. Drafts are keyed per answer. IndexedDB stores a frozen copy of each submission before marking. Only the latest marked attempt per assessment counts towards cumulative scores. Export JSON for exact whitespace, IDs and choice values. Clearing browser data clears local records.

Custom courses and image transcription use Lovable AI. Live calls require a verified Supabase session and a user ID on the server-side `FOLIO_AI_USER_IDS` comma-separated allowlist, as well as `LOVABLE_API_KEY`. An empty allowlist disables paid inference. Local study needs neither sign-in nor a key. Existing authorised users can sign in at `/auth`. An optional `LOVABLE_TUTOR_MODEL` selects the gateway model. The browser loads PDF.js when a PDF is first opened.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://visual-page-recreation-tool.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/97c015bf-3e42-4676-b4d2-5c2bc5842518).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```


## Study pack and feedback formats

In the library, expand **Manage documents and imported study packs** to import a pack. To recover the previous bundled courses, expand **Recover a previous built-in course**, or open the existing **Previous study archive**. Existing room IDs, drafts and submissions are unchanged. The legacy archive remains bundled during this compatibility phase. Each pack has `schema: "folio-pack-v1"`, a subject, format, lessons and mocks. A lesson contains a title, optional chapter, difficulty, refs, topics, sections and questions. A section uses title and text plus optional math (Unicode), code, table (rows of cells), or steps in an explorer. A mock contains a title and questions. Use positive integer marks and unique, permanent IDs for questions and their optional parts. Supported answer types are definition, short, theory, calculation, programming, scenario, single and multi. Choice fields require unique options. An optional correct key holds one option, a list of options, or an exact number. Pack keys are locally inspectable. Omit a key for written method, explanation or programming work that requires an examiner.

**Results → Export for ChatGPT** downloads the exact submitted questions, answers, part IDs, and instructions for returning feedback. **Import feedback** accepts `folio-feedback-v1` JSON with the matching attemptId, one row containing key, earned, feedback and model for each leaf, and optional strengths, weaknesses, priorities and worked-example text. A pending subjective answer never counts as an automatic zero. The original submitted answer stays frozen.

The bundled SDS600 papers are tutor-created practice. They follow the scope of the SDS600 Exam Study Guide, the Practice Question Bank, and the calculation and Python papers and their memoranda. Each mock totals 100 marks. The first lesson's 20-mark assessment starts unsubmitted. PDF transcripts may omit diagrams and formula layout; compare the original PDF in the reader. PDF extraction downloads PDF.js on first use; scanned-page transcription requires authorised AI.
