# Folio exam tutor

The homepage is a subject-independent exam tutor. Complete the workspace check, then add study materials or open the built-in linear regression course. The original SmartMed project is available at `/smartmed`.

Answers, source files and results are saved in the current browser. **Backup Answers** copies all parts, including unfinished ones. **Submit Answers for Marking** sends a snapshot to the site's study conversation. The sample course works without an AI credential.

Custom courses and image transcription use Lovable AI. Enable AI in Lovable Cloud and provide `LOVABLE_API_KEY` in the server environment. An optional `LOVABLE_TUTOR_MODEL` selects the gateway model. The browser loads PDF.js when a PDF is first opened.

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

