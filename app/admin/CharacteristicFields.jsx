'use client';

import { useState } from 'react';
import './characteristic-fields.css';

export default function CharacteristicFields({ value, onChange, specifications }) {
  const [query, setQuery] = useState('');
  const available = specifications.filter((item) => !Object.hasOwn(value, item.title) && item.title.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')));

  return <fieldset className="editor-fieldset">
    <legend>Характеристики</legend>
    <p className="field-help">Добавьте характеристики из справочника и заполните значения.</p>
    {Object.entries(value).map(([title, current]) => {
      const specification = specifications.find((item) => item.title === title);
      const type = specification?.payload?.valueType || 'text';
      const isRange = type === 'range' || (current && typeof current === 'object');
      const label = title + (specification?.payload?.unit ? ', ' + specification.payload.unit : '');
      return <div className="characteristic-item" key={title}>
        <div className="characteristic-item__head"><strong>{label}</strong><button type="button" onClick={() => {
          const next = { ...value };
          delete next[title];
          onChange(next);
        }} aria-label={'Удалить характеристику ' + title}>Удалить</button></div>
        {!specification && <small>Характеристика отсутствует в справочнике</small>}
        {type === 'number' && <label className="field-control"><span>Формат значения: {label}</span><select value={isRange ? 'range' : 'number'} onChange={(event) => {
          const nextValue = event.target.value === 'range' ? { min: current ?? '', max: current ?? '' } : (current?.min === current?.max ? current.min : '');
          onChange({ ...value, [title]: nextValue });
        }}><option value="number">Число</option><option value="range">Диапазон чисел</option></select></label>}
        {isRange && current && typeof current === 'object' ? <div className="editor-grid">
          {['min', 'max'].map((bound) => <label className="field-control" key={bound}><span>{label + (bound === 'min' ? ' — от' : ' — до')}</span><input type="number" step="any" required value={current[bound] ?? ''} onChange={(event) => onChange({ ...value, [title]: { ...current, [bound]: event.target.value } })} /></label>)}
        </div> : <label className="field-control"><span>{label}</span><input required type={type === 'number' ? 'number' : 'text'} step={type === 'number' ? 'any' : undefined} value={current ?? ''} onChange={(event) => onChange({ ...value, [title]: event.target.value })} /></label>}
      </div>;
    })}
    {specifications.length ? <div className="characteristic-search">
      <label className="field-control"><span>Добавить характеристику</span><input type="search" placeholder="Поиск по названию" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      {query.trim() && (available.length ? <div className="characteristic-search__results">{available.map((item) => <button type="button" key={item.id} onClick={() => {
        onChange({ ...value, [item.title]: item.payload?.valueType === 'range' ? { min: '', max: '' } : '' });
        setQuery('');
      }}>{item.title}{item.payload?.unit ? ', ' + item.payload.unit : ''}</button>)}</div> : <small>Подходящих характеристик нет.</small>)}
    </div> : <small>Сначала добавьте характеристики в соответствующем разделе.</small>}
  </fieldset>;
}
