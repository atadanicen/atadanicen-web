# atadanicen.com

Source of [atadanicen.com](https://atadanicen.com), the personal site of Atadan Icen: projects, background and the build journal of SAM, in English and Turkish.

Plain HTML, CSS and JavaScript served by nginx. There is no framework, build step or package manager: the files in `html-site/` are what gets served.

## Run locally

With Docker, using the same nginx config as production:

```bash
docker build -t atadanicen-web html-site
docker run --rm -p 8080:80 atadanicen-web
```

Open http://localhost:8080. Rebuild after a change, because the files are copied into the image.

For quick edits, any static server works:

```bash
python3 -m http.server 8080 --directory html-site
```

Here pages need their extension (`/sam.html`), so links such as `/sam` return 404. In production, nginx maps `/sam` to `sam.html`.

## Structure

| Path in `html-site/` | Purpose |
| --- | --- |
| `index.html`, `tr.html` | Home page in English and Turkish |
| `sam.html`, `sam-tr.html` | SAM build journal in English and Turkish |
| `en/`, `tr/` | Redirects from old URLs |
| `style.css` | All styles, shared by every page |
| `sound.js` | Sound effects and the Spotify player on the home page |
| `snow.js` | Snow from December to February |
| `nginx.conf`, `Dockerfile` | Production server |
| `sitemap.xml`, `robots.txt`, `llms.txt` | Files for search engines and AI crawlers |

## Making changes

- **Both languages:** each page is a separate file per language. Make every content change in both.
- **Links:** link to pages without `.html`. nginx redirects the `.html` URLs to the clean ones.
- **New page:** add its canonical and `hreflang` tags, and list it in `sitemap.xml` and `llms.txt`.
- **Content update:** set the page's `<lastmod>` in `sitemap.xml`.
