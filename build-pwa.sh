#!/bin/sh
# Baut pwa/index.html aus app.html (gleicher Code wie die Vorschau) plus PWA-Kopf.
cd "$(dirname "$0")"
{
cat <<'HEAD'
<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Zielform">
<meta name="theme-color" content="#c8432b">
<script src="config.js"></script>
<script src="vendor/supabase.js"></script>
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}[hidden]{display:none!important}</style>
</head><body>
HEAD
cat app.html
cat <<'FOOT'
<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');</script>
</body></html>
FOOT
} > pwa/index.html
echo "pwa/index.html gebaut"
