# arpit.blog

Personal blog: a static Astro site. Content lives in `src/data/`; its front matter is checked by the schemas in `src/content.config.ts`.

- `npm run dev`: dev server at `localhost:4321`
- `npm run build`: tests (including the house-rule lints in `src/lint/`), `astro check`, then the build to `dist/`
- `npm run books:colors`: write book cover colors into `books.json`
