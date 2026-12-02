"""Transactional record recycling with a 30-day retention period."""
import json
import sqlite3
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from backend.database import columns as database_columns, is_postgres


def now_utc():
    return datetime.now(timezone.utc)


def initialize(conn):
    if is_postgres(conn):
        return
    conn.execute('''CREATE TABLE IF NOT EXISTS recycled_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT, dataset_id TEXT NOT NULL,
        record_id INTEGER NOT NULL, record_json TEXT NOT NULL,
        deleted_at TEXT NOT NULL, expires_at TEXT NOT NULL)''')
    conn.execute('CREATE INDEX IF NOT EXISTS idx_recycle_dataset_expiry ON recycled_records(dataset_id,expires_at)')


def purge(conn, dataset_id=None):
    if dataset_id is None:
        conn.execute('DELETE FROM recycled_records WHERE expires_at<=?', (now_utc().isoformat(),))
    else:
        conn.execute('DELETE FROM recycled_records WHERE expires_at<=? AND dataset_id=?', (now_utc().isoformat(),dataset_id))


def move_to_bin(conn, record_id, dataset_id):
    purge(conn, dataset_id)
    row=conn.execute('SELECT * FROM records WHERE id=? AND dataset_id=?',(record_id,dataset_id)).fetchone()
    if not row:
        raise HTTPException(404,'Record not found')
    deleted=now_utc()
    expires=deleted+timedelta(days=30)
    result=conn.execute('INSERT INTO recycled_records(dataset_id,record_id,record_json,deleted_at,expires_at) VALUES (?,?,?,?,?)',
                       (dataset_id,record_id,json.dumps(dict(row)),deleted.isoformat(),expires.isoformat()))
    conn.execute('DELETE FROM records WHERE id=? AND dataset_id=?',(record_id,dataset_id))
    return dict(status='recycled',id=record_id,recycle_id=result.lastrowid,expires_at=expires.isoformat())


def list_records(conn, dataset_id):
    purge(conn,dataset_id)
    result=[]
    for row in conn.execute('SELECT * FROM recycled_records WHERE dataset_id=? ORDER BY deleted_at DESC,id DESC',(dataset_id,)):
        record=json.loads(row['record_json'])
        result.append(dict(id=row['id'],record_id=row['record_id'],deleted_at=row['deleted_at'],expires_at=row['expires_at'],
                           learner_name=record.get('learner_name'),learner_surname=record.get('learner_surname'),
                           session_number=record.get('session_number'),province=record.get('province')))
    return result


def restore(conn, recycle_id, dataset_id):
    purge(conn,dataset_id)
    row=conn.execute('SELECT * FROM recycled_records WHERE id=? AND dataset_id=?',(recycle_id,dataset_id)).fetchone()
    if not row:
        raise HTTPException(404,'Deleted record not found or its 30-day retention period has expired')
    record=json.loads(row['record_json'])
    record['dataset_id']=dataset_id
    record_columns=database_columns(conn, 'records')
    values={k:v for k,v in record.items() if k in record_columns}
    names=','.join('"'+k+'"' for k in values)
    try:
        conn.execute(f'INSERT INTO records ({names}) VALUES ({",".join("?" for _ in values)})',list(values.values()))
    except sqlite3.IntegrityError as error:
        raise HTTPException(409,'A record with this ID or learner/session already exists. Resolve the duplicate before restoring; the deleted record remains in the Recycle bin.') from error
    conn.execute('DELETE FROM recycled_records WHERE id=? AND dataset_id=?',(recycle_id,dataset_id))
    return dict(status='restored',id=record['id'])
