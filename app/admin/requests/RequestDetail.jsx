'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '../../lib/api';

const intents = { repair: 'Ремонт', project: 'Проект', purchase: 'Покупка', general: 'Общий вопрос' };

export default function RequestDetail({ id }) {
  const [request, setRequest] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`${adminApi}/requests/${encodeURIComponent(id)}`, { credentials: 'include', signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 404 ? 'Заявка не найдена.' : 'Не удалось загрузить заявку.');
        const data = await response.json();
        setRequest(data);
        setStatus(data.status);
      } catch (err) {
        if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить заявку.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [id]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const response = await fetch(`${adminApi}/requests/${encodeURIComponent(id)}`, {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(response.status === 404 ? 'Заявка не найдена.' : 'Не удалось изменить статус.');
      setRequest((current) => ({ ...current, status }));
      setSaved(true);
    } catch (err) {
      setError(err.message || 'Не удалось изменить статус.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p role="status">Загрузка заявки…</p>;
  if (!request) return <div className="form-error admin-message" role="alert">{error}</div>;
  const date = (value) => value ? new Date(value).toLocaleString('ru-RU') : '—';
  return <form className="editor-card" onSubmit={save}>
    <div className="editor-card__heading"><h2>Данные заявки</h2></div>
    <div><strong>Имя:</strong> {request.name || '—'}</div>
    <div><strong>Телефон:</strong> {request.phone || '—'}</div>
    <div><strong>Тип обращения:</strong> {intents[request.intent] || 'Общий вопрос'}</div>
    <div><strong>Тема:</strong> {request.subject_title || '—'}</div>
    <div><strong>Страница:</strong> {request.source_path || '—'}</div>
    <div><strong>Комментарий:</strong> <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{request.message || '—'}</span></div>
    <div><strong>Дата обращения:</strong> {date(request.created_at)}</div>
    <div><strong>Обновлено:</strong> {date(request.updated_at)}</div>
    <label className="field-control"><span>Статус</span><select value={status} onChange={(event) => { setStatus(event.target.value); setSaved(false); }} disabled={saving}><option>Новая</option><option>В работе</option><option>Обработана</option></select></label>
    {error && <div className="form-error admin-message" role="alert">{error}</div>}
    {saved && <p role="status">Статус сохранён.</p>}
    <div className="editor-actions"><button className="admin-primary" disabled={saving || status === request.status}>{saving ? 'Сохраняем…' : 'Сохранить статус'}</button></div>
  </form>;
}
