/var/www/affiliate/Affiliate-_Campaign/backend/.venv/bin/gunicorn \
  -k uvicorn.workers.UvicornWorker \
  -w 1 \
  -b 127.0.0.1:8000 \
  main:app
