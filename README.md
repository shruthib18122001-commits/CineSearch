# Movie Explorer

Movie Explorer is a small Flask web app for searching movies using The Movie Database (TMDB) API and optionally showing a YouTube trailer.

## Features

- Search for movies by title.
- View movie details with overview, runtime, genres, rating, and cast.
- Optional YouTube trailer lookup when `YOUTUBE_API_KEY` is configured.
- Simple frontend served from `templates/index.html` with static assets in `static/`.

## Requirements

- Python 3.9+ (recommended)
- `flask`
- `requests`
- `gunicorn` (for production deployment)

Install dependencies from `requirements.txt`:

```bash
pip install -r requirements.txt
```

## Environment

The app requires a TMDB API key. Optionally, a YouTube Data API key can be configured for trailer search.

Create a `.env` file in the project root or set environment variables directly:

```env
TMDB_API_KEY=your_tmdb_api_key
YOUTUBE_API_KEY=your_youtube_api_key
```

## Running Locally

```bash
python app.py
```

Then open `http://127.0.0.1:5000` in your browser.

## Production

Use Gunicorn to serve the app in production:

```bash
gunicorn app:app
```

## Project Structure

- `app.py` - Flask application and API proxy logic.
- `templates/index.html` - Main frontend HTML template.
- `static/css/styles.css` - Styles for the UI.
- `static/js/app.js` - Frontend application logic.
- `requirements.txt` - Python dependencies.

## Notes

- The app loads local `.env` values without overriding existing environment variables.
- TMDB is required for search and movie detail endpoints.
- YouTube trailer lookup is optional; if no `YOUTUBE_API_KEY` is set, detail requests still work.
