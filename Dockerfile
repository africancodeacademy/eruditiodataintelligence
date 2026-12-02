FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 APP_ENV=production HOST=0.0.0.0 PORT=8000
WORKDIR /app
RUN addgroup --system eruditio && adduser --system --ingroup eruditio eruditio
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend ./backend
COPY frontend ./frontend
COPY run.py ./run.py
RUN mkdir -p /app/data/uploads && chown -R eruditio:eruditio /app/data
USER eruditio
EXPOSE 8000
VOLUME ["/app/data"]
CMD ["python", "run.py"]
