Build Satis and start the preview server with the CLI proxy for token-free testing.

```bash
npm run build && cp dist/index.src.html dist/index.html && node scripts/satis-cli-proxy.cjs &
sleep 1 && npm run preview -- --port 4173
```
