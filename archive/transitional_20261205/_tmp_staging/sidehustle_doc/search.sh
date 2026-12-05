#!/bin/bash
Q="$1"
ENC=$(node -e "process.stdout.write(encodeURIComponent(process.argv[1]))" "$Q")
curl -s -L -m 30 -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36" -H "Accept-Language: en-US,en;q=0.9" "https://duckduckgo.com/html/?q=${ENC}" -o r.html
node -e "const fs=require('fs'),h=fs.readFileSync('r.html','utf8'); const items=[...h.matchAll(/class=\"result__snippet\">([^<]+)</g)]; items.slice(0,10).forEach(m=>console.log(m[1]));"
