#!/usr/bin/env python3
"""
Matts YouTube — Local proxy server
Serves the app + proxies YouTube search to bypass CORS.
Run: python3 server.py
"""

import http.server
import urllib.request
import urllib.parse
import re
import json
import os
import sys

PORT = 8090
APP_DIR = os.path.dirname(os.path.abspath(__file__))


def parse_youtube_search(query, max_results=20):
    """Fetch YouTube search results by scraping the initial HTML data."""
    url = 'https://www.youtube.com/results?search_query=' + urllib.parse.quote(query)
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html',
        'Accept-Language': 'en-US,en;q=0.9'
    })
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            html = resp.read().decode('utf-8', errors='replace')
    except Exception as e:
        return {'error': str(e)}

    results = []
    # YouTube embeds results in ytInitialData JSON
    match = re.search(r'var ytInitialData\s*=\s*(\{.+?\});(?:\s|</script>)', html, re.DOTALL)
    if not match:
        match = re.search(r'ytInitialData"\s*:\s*(\{.+?\})\s*,\s*"', html, re.DOTALL)
    if not match:
        return {'error': 'Could not find ytInitialData'}

    try:
        data = json.loads(match.group(1))
    except json.JSONDecodeError:
        # Try to fix common JSON issues
        raw = match.group(1)
        raw = re.sub(r'\\\'', '\\\\', raw)
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            return {'error': 'JSON parse failed'}

    # Navigate to videoRenderer items
    def find_videos(obj, depth=0):
        if depth > 10:
            return
        if isinstance(obj, dict):
            if 'videoRenderer' in obj:
                v = obj['videoRenderer']
                vid = v.get('videoId', '')
                title = ''
                if 'title' in v:
                    runs = v['title'].get('runs', [])
                    title = ''.join(r.get('text', '') for r in runs)
                channel = ''
                if 'ownerText' in v:
                    runs = v['ownerText'].get('runs', [])
                    channel = ''.join(r.get('text', '') for r in runs)
                elif 'longBylineText' in v:
                    runs = v['longBylineText'].get('runs', [])
                    channel = ''.join(r.get('text', '') for r in runs)
                views = ''
                if 'viewCountText' in v:
                    views = v['viewCountText'].get('simpleText', '')
                    if not views and 'runs' in v['viewCountText']:
                        views = ''.join(r.get('text', '') for r in v['viewCountText']['runs'])
                thumb = ''
                if 'thumbnail' in v:
                    thumbs = v['thumbnail'].get('thumbnails', [])
                    if thumbs:
                        thumb = thumbs[-1].get('url', '')
                if vid:
                    results.append({
                        'id': vid,
                        'title': title,
                        'channel': channel,
                        'views': views,
                        'thumb': thumb
                    })
            for val in obj.values():
                find_videos(val, depth + 1)
        elif isinstance(obj, list):
            for item in obj:
                find_videos(item, depth + 1)

    find_videos(data)
    return {'results': results[:max_results]}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=APP_DIR, **kwargs)

    def do_GET(self):
        if self.path.startswith('/api/search'):
            self.handle_search()
        elif self.path.startswith('/api/trending'):
            self.handle_trending()
        else:
            super().do_GET()

    def handle_search(self):
        parsed = urllib.parse.urlparse(self.path)
        params = urllib.parse.parse_qs(parsed.query)
        query = params.get('q', [''])[0]
        if not query:
            self.send_json({'error': 'No query provided'}, 400)
            return
        result = parse_youtube_search(query)
        self.send_json(result)

    def handle_trending(self):
        # Use a popular search as "trending"
        result = parse_youtube_search('trending videos 2026', max_results=15)
        self.send_json(result)

    def send_json(self, data, code=200):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        print(f'  [{self.log_date_time_string()}] {args[0]}')


if __name__ == '__main__':
    print(f'Matts YouTube server → http://localhost:{PORT}')
    print(f'Proxy: /api/search?q=...  /api/trending')
    server = http.server.ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nServer stopped.')
        server.server_close()
