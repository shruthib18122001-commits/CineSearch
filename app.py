import os
from pathlib import Path

import requests
from flask import Flask, jsonify, render_template, request, url_for

# Core paths and API endpoints used across the Flask app.
PROJECT_ROOT = Path(__file__).resolve().parent
TMDB_BASE = 'https://api.themoviedb.org/3'
YT_BASE = 'https://www.googleapis.com/youtube/v3/search'
TMDB_KEY_NAME = 'TMDB_API_KEY'
YOUTUBE_KEY_NAME = 'YOUTUBE_API_KEY'


def load_local_env(env_path=PROJECT_ROOT / '.env'):
    """Load local .env values without overriding real environment variables."""
    if not env_path.exists():
        return

    # Keep local development keys out of the codebase while letting real env vars win.
    for raw_line in env_path.read_text(encoding='utf-8').splitlines():
        line = raw_line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue

        key, value = line.split('=', 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


load_local_env()

# Flask app setup plus aggressive reload/no-cache behavior for local UI work.
app = Flask(__name__)
app.config['TEMPLATES_AUTO_RELOAD'] = True
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 0
app.jinja_env.auto_reload = True


# Append a version token to static files so browsers pick up fresh CSS and JS.
def _static_version(filename):
    """Return a file mtime to bust stale browser caches for static assets."""
    path = Path(app.static_folder) / filename
    return int(path.stat().st_mtime) if path.exists() else 0


# Validate secret values before contacting external APIs.
def _validate_api_key(name, value):
    if not value:
        return f'Server is missing {name} configuration'

    # Reject pasted "KEY=value KEY2=value" mistakes before they reach the API.
    if any(char.isspace() for char in value):
        return f'{name} is invalid. Set each API key separately without spaces.'

    if 'TMDB_API_KEY=' in value or 'YOUTUBE_API_KEY=' in value:
        return (
            f'{name} is invalid. It looks like multiple environment variables '
            'were pasted into one value.'
        )

    return None


# Required keys stop the request immediately if the config is broken.
def _get_required_api_key(name):
    value = os.environ.get(name, '').strip()
    validation_error = _validate_api_key(name, value)
    if validation_error:
        return None, validation_error
    return value, None


# Optional keys allow the rest of the response to load even without a trailer.
def _get_optional_api_key(name):
    value = os.environ.get(name, '').strip()
    if not value:
        return None

    if _validate_api_key(name, value):
        return None

    return value


def _upstream_error(message):
    return jsonify({'error': message}), 502


# Trailer lookup stays separate so movie detail can stay focused on TMDB data.
def _fetch_trailer_id(movie_title):
    youtube_key = _get_optional_api_key(YOUTUBE_KEY_NAME)
    if not youtube_key:
        return None

    try:
        # A single top match keeps the detail response small and fast for the UI.
        yt_resp = requests.get(
            YT_BASE,
            params={
                'part': 'snippet',
                'q': f'{movie_title} official trailer',
                'type': 'video',
                'maxResults': 1,
                'key': youtube_key,
            },
            timeout=10,
        )
        yt_resp.raise_for_status()
        yt_data = yt_resp.json()
        items = yt_data.get('items', [])
        if items:
            return items[0]['id']['videoId']
    except requests.RequestException:
        return None

    return None


@app.context_processor
def inject_static_url():
    # Make the cache-busted static helper available inside Jinja templates.
    def static_url(filename):
        return url_for('static', filename=filename, v=_static_version(filename))

    return {'static_url': static_url}


@app.after_request
def add_no_cache_headers(response):
    # Prevent stale HTML from mixing with newer CSS or JS in the browser cache.
    if response.mimetype == 'text/html':
        response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        response.headers['Pragma'] = 'no-cache'
        response.headers['Expires'] = '0'
    return response


# Main page route.
@app.route('/')
def index():
    """Serve the main page."""
    return render_template('index.html')


# Search route that proxies TMDB results to the frontend.
@app.route('/api/search')
def search():
    """Proxy movie search to TMDB."""
    query = request.args.get('q', '').strip()
    if not query:
        return jsonify({'error': 'Query is required'}), 400

    tmdb_key, config_error = _get_required_api_key(TMDB_KEY_NAME)
    if config_error:
        return jsonify({'error': config_error}), 500

    try:
        resp = requests.get(
            f'{TMDB_BASE}/search/movie',
            params={'query': query, 'api_key': tmdb_key},
            timeout=10,
        )
        resp.raise_for_status()
        return jsonify(resp.json())
    except requests.HTTPError as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        if status_code == 401:
            return _upstream_error(
                'TMDB rejected the request. Check that TMDB_API_KEY is valid and set separately.'
            )
        return _upstream_error('Failed to fetch search results from TMDB.')
    except requests.RequestException:
        return _upstream_error('Failed to reach TMDB right now.')


# Detail route that combines TMDB movie data with an optional trailer id.
@app.route('/api/movie/<int:movie_id>')
def movie_detail(movie_id):
    """Return movie details plus a YouTube trailer when available."""
    tmdb_key, config_error = _get_required_api_key(TMDB_KEY_NAME)
    if config_error:
        return jsonify({'error': config_error}), 500

    try:
        detail_resp = requests.get(
            f'{TMDB_BASE}/movie/{movie_id}',
            params={'append_to_response': 'credits', 'api_key': tmdb_key},
            timeout=10,
        )
        detail_resp.raise_for_status()
        movie = detail_resp.json()
        movie['youtube_trailer_id'] = _fetch_trailer_id(movie.get('title', ''))
        return jsonify(movie)
    except requests.HTTPError as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        if status_code == 401:
            return _upstream_error(
                'TMDB rejected the request. Check that TMDB_API_KEY is valid and set separately.'
            )
        return _upstream_error('Failed to fetch movie details from TMDB.')
    except requests.RequestException:
        return _upstream_error('Failed to reach TMDB right now.')


# Local development entry point.
if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
