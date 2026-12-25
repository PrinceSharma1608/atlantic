"""Railway runs Gunicorn from the repository root."""
import os

# Threads overlap independent database and network waits. Each thread can hold
# one database connection, so size the deployment pool as workers * threads.
worker_class = "gthread"
workers = int(os.getenv("WEB_CONCURRENCY", "2"))
threads = int(os.getenv("GUNICORN_THREADS", "4"))
