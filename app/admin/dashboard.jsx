'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { adminApi, apiOrigin, authApi } from '../lib/api';
import PasswordInput from './PasswordInput';
import RequestDetail from './requests/RequestDetail';
import CharacteristicFields from './CharacteristicFields';
import { catalogGroups } from '../lib/catalog-seo';
import { ArticleBody } from '../components/Editorial/Editorial';

const modules = [
  ['products', 'Каталог'],
  ['categories', 'Категории'],
  ['specifications', 'Характеристики'],
  ['tags', 'Теги'],
  ['services', 'Направления'],
  ['reviews', 'Отзывы'],
  ['works', 'Проекты'],
  ['articles', 'Статьи'],
  ['faqs', 'Вопросы и ответы'],
  ['contacts', 'Контакты'],
  ['privacy-policy', 'Политика персональных данных'],
  ['maintenance', 'Техническое обслуживание'],
  ['requests', 'Заявки'],
];

const navigationGroups = [
  { title: 'Справочники', items: ['categories', 'specifications', 'tags'] },
  { title: 'Содержание сайта', items: ['services', 'works', 'articles', 'faqs', 'reviews', 'contacts', 'privacy-policy'] },
  { title: 'Настройки', items: ['maintenance'] },
  { title: 'Доступ', items: ['username', 'password'] },
];
const settingsLabels = { username: 'Смена логина', password: 'Смена пароля' };
const sectionLabel = (id) => modules.find(([key]) => key === id)?.[1] || settingsLabels[id] || id;

const api = adminApi;
const editable = ['products', 'categories', 'tags', 'specifications', 'services', 'reviews', 'works', 'contacts', 'articles', 'faqs'];
const mediaTypes = 'image/jpeg,image/png,image/webp,video/mp4,video/webm';
const imageTypes = 'image/jpeg,image/png,image/webp';

function parseWorkStages(content = '') {
  return content
    .split(/\r?\n/)
    .map((description) => description.replace(/^\s*(?:\d+[.)]|[-*•–—])\s*/, '').trim())
    .filter(Boolean)
    .map((description) => ({ description, image: '' }));
}

function emptyPayload(section) {
  if (section === 'products') return { description: '', media: [], characteristics: {}, variants: [], categoryIds: [], tagIds: [] };
  if (section === 'categories') return { parentId: null };
  if (section === 'specifications') return { valueType: 'text', unit: '', filterMode: 'values' };
  if (section === 'reviews') return { authorName: '', text: '' };
  if (section === 'faqs') return { answer: '', target: 'home' };
  if (section === 'articles') return { excerpt: '', body: '', cover: '', coverAlt: '', author: '', reviewer: '', publishedAt: '', seoTitle: '', seoDescription: '', productSlugs: [], workSlugs: [], categorySlugs: [] };
  if (section === 'services') return { description: '', content: '', media: [] };
  if (section === 'works') return { description: '', content: '', media: [], stages: [] };
  if (section === 'contacts') return { phone: '', email: '', address: '', workHours: '', max: '', whatsapp: '', telegram: '', legalName: '', inn: '', ogrn: '', legalAddress: '' };
  return {};
}

function slugify(value) {
  const map = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  return value.toLowerCase().replace(/[а-яё]/g, (letter) => map[letter]).trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function mediaSource(url) {
  return url && url.startsWith('/') ? apiOrigin + url : url;
}

function productCatalogDetails(product) {
  const variants = product.payload?.variants || [];
  const pricedVariants = variants.filter((variant) => typeof variant.priceRub === 'number' && Number.isFinite(variant.priceRub));
  const cheapest = pricedVariants.reduce((lowest, variant) => !lowest || variant.priceRub < lowest.priceRub ? variant : lowest, null);
  const media = [...(cheapest?.media || []), ...(product.payload?.media || []), ...variants.flatMap((variant) => variant.media || []), ...(product.payload?.stages || []).map((stage) => stage.image).filter(Boolean)];
  const image = media.map((item) => typeof item === 'string' ? item : item?.url).find((url) => url && !/\.(mp4|webm|mov)(?:[?#]|$)/i.test(url))
    || media.map((item) => typeof item === 'string' ? item : item?.url).find(Boolean);
  const price = variants.length ? (pricedVariants.length ? Number(cheapest.priceRub) : null) : product.payload?.priceRub;
  return {
    image,
    price: price == null || price === '' ? null : Number(price),
    priceIsFrom: variants.length > 0 || product.payload?.priceIsFrom !== false,
  };
}

function ProductThumbnail({ product }) {
  const [failed, setFailed] = useState(false);
  const { image } = productCatalogDetails(product);
  return <span className="catalog-product__image">{image && !failed ? <img src={mediaSource(image)} alt="" loading="lazy" onError={() => setFailed(true)} /> : <span>Нет фото</span>}</span>;
}

function MediaImage({ src, alt = '', className = '' }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <span className={'media-image-failed ' + className}>Фото недоступно</span>
    : <img className={className} src={mediaSource(src)} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}

function recordDisplayTitle(section, row) {
  return section === 'reviews' ? row.payload?.authorName || row.title || 'Отзыв' : row.title;
}

function recordSummary(section, row) {
  if (section === 'reviews') return row.payload?.text || '';
  if (section === 'faqs') return row.payload?.answer || '';
  if (section === 'articles') return row.payload?.excerpt || '';
  if (section === 'services' || section === 'works') return row.payload?.description || row.payload?.content || '';
  return '';
}

function ProductCategorySelector({ categories, selected, onChange }) {
  const [query, setQuery] = useState('');
  const visible = categories.filter((category) => category.title.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')));
  return <fieldset className="editor-fieldset category-selector">
    <legend>Категории</legend>
    <label className="category-search"><span>Найти категорию</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Название категории" /></label>
    {visible.length ? <div className="category-options">{visible.map((category) => (
      <label className="check-line check-line--compact" key={category.id}>
        <input type="checkbox" checked={selected.includes(category.id)} onChange={(event) => onChange(event.target.checked ? [...selected, category.id] : selected.filter((id) => id !== category.id))} />
        <span>{category.title}</span>
      </label>
    ))}</div> : <small>{categories.length ? 'Категории не найдены.' : 'Сначала добавьте категории.'}</small>}
    {!!selected.length && <small>Выбрано категорий: {selected.length}</small>}
  </fieldset>;
}

function ProductLivePreview({ edit }) {
  const payload = edit.payload || {};
  const variants = payload.variants || [];
  const cheapest = variants.filter((variant) => typeof variant.priceRub === 'number' && Number.isFinite(variant.priceRub))
    .reduce((lowest, variant) => !lowest || variant.priceRub < lowest.priceRub ? variant : lowest, null);
  const media = [...(cheapest?.media || []), ...(payload.media || []), ...variants.flatMap((variant) => variant.media || [])];
  const urls = media.map((item) => typeof item === 'string' ? item : item?.url).filter(Boolean);
  const image = urls.find((url) => !/\.(mp4|webm|mov)(?:[?#]|$)/i.test(url)) || urls[0];
  const prices = variants.map((variant) => variant.priceRub).filter((value) => value !== '' && value != null && Number.isFinite(Number(value))).map(Number);
  const price = variants.length ? (prices.length === variants.length ? Math.min(...prices) : null) : payload.priceRub;
  return <section className="product-block product-preview" aria-label="Пример карточки в каталоге">
    <div><h3>Как будет выглядеть в каталоге</h3><p>Предварительный просмотр</p></div>
    <div className="product-preview__card">
      <div className="product-preview__image">{image ? (/\.(mp4|webm|mov)(?:[?#]|$)/i.test(image) ? <video src={mediaSource(image)} muted playsInline preload="metadata" aria-label="Видео товара" /> : <img src={mediaSource(image)} alt="Фото товара" />) : <span>Здесь появится фото товара</span>}</div>
      <div className="product-preview__info"><strong>{edit.title || 'Название товара'}</strong>{price != null && price !== '' && <span>{`${variants.length || payload.priceIsFrom !== false ? 'от ' : ''}${new Intl.NumberFormat('ru-RU').format(price)} ₽`}</span>}</div>
    </div>
  </section>;
}

function formatSize(bytes) {
  return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' КБ' : (bytes / 1024 / 1024).toFixed(1) + ' МБ';
}

function formatCount(count, forms) {
  const value = Math.abs(count) % 100;
  const last = value % 10;
  return `${count} ${forms[value > 10 && value < 20 ? 2 : last > 1 && last < 5 ? 1 : last === 1 ? 0 : 2]}`;
}

function FormField({ label, help, children, className = '' }) {
  return (
    <label className={'field-control ' + className}>
      <span>{label}</span>
      {children}
      {help && <small>{help}</small>}
    </label>
  );
}

function ExpandableList({ items, renderItem, className = '', compact = true }) {
  const visibleItems = compact ? items.slice(0, 5) : items;
  return (
    <div className={'expandable-list ' + className}>
      {visibleItems.map(renderItem)}
      {compact && items.length > 5 && <details className="expandable-list__more">
        <summary><span>Показать все ({items.length - 5})</span><span className="expandable-list__collapse">Свернуть</span></summary>
        <div className="expandable-list__items">{items.slice(5).map(renderItem)}</div>
      </details>}
    </div>
  );
}

function MediaSelector({ label, help, mediaFiles, value, onChange, onUpload, onDeleteMedia, singleImage = false, productPhoto = false }) {
  const [uploading, setUploading] = useState(false);
  const [recentlyRemoved, setRecentlyRemoved] = useState([]);
  const [activeUrl, setActiveUrl] = useState('');
  const [failedActiveUrl, setFailedActiveUrl] = useState('');
  const selectorId = useId();
  const selected = Array.isArray(value) ? value.map((item) => typeof item === 'string' ? item : item?.url).filter(Boolean) : [];
  const active = selected.includes(activeUrl) ? activeUrl : selected[0];
  const availableFiles = mediaFiles.filter((file) => singleImage ? file.type.startsWith('image/') : file.type.startsWith('image/') || file.type.startsWith('video/'));
  const previewImage = selected.find((url) => {
    const file = mediaFiles.find((item) => item.url === url);
    return file ? file.type.startsWith('image/') : !/\.(mp4|webm)(?:[?#]|$)/i.test(url);
  });
  const visibleUrls = [...new Set([...selected, ...recentlyRemoved])];
  const unlisted = visibleUrls.filter((url) => !mediaFiles.some((file) => file.url === url));
  const visibleFiles = availableFiles.filter((file) => visibleUrls.includes(file.url));
  const otherFiles = availableFiles.filter((file) => !visibleUrls.includes(file.url));

  function updateSelection(next) {
    const removed = selected.filter((url) => !next.includes(url));
    if (removed.length) setRecentlyRemoved((current) => [...new Set([...current, ...removed])]);
    onChange(next);
  }

  async function addFile(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const uploaded = await onUpload(file);
      if (uploaded?.url && (singleImage || !selected.includes(uploaded.url))) {
        updateSelection(singleImage ? [uploaded.url] : [...selected, uploaded.url]);
        setActiveUrl(uploaded.url);
      }
    } finally {
      setUploading(false);
      input.value = '';
    }
  }

  function renderMediaOption(item) {
    if (item.file) {
      const file = item.file;
      const isVideo = file.type.startsWith('video/');
      const checked = selected.includes(file.url);
      return (
        <div className={'media-option' + (checked ? ' is-selected' : '')} key={file.id}>
          <input
            id={`${selectorId}-media-option-${file.id}`}
            className="media-option__check"
            type="checkbox"
            checked={checked}
            onChange={(event) => {
              if (event.target.checked) setActiveUrl(file.url);
              updateSelection(singleImage
                ? (event.target.checked ? [file.url] : [])
                : (event.target.checked ? [...selected, file.url] : selected.filter((url) => url !== file.url)));
            }}
          />
          <label className="media-option__label" htmlFor={`${selectorId}-media-option-${file.id}`}>
            <span className="media-option__preview">
              {isVideo ? <span className="media-option__video">▶ Видео</span> : <MediaImage src={file.url} />}
            </span>
            <span className="media-option__name">{file.name}</span>
            <small>{formatSize(file.size)}</small>
          </label>
          {!checked && <button className="media-option__delete" type="button" onClick={() => onDeleteMedia(file)}>Удалить файл</button>}
        </div>
      );
    }

    const { url } = item;
    return (
      <label className={'media-option media-option--unlisted' + (selected.includes(url) ? ' is-selected' : '')} key={url}>
        <input
          className="media-option__check"
          type="checkbox"
          checked={selected.includes(url)}
          onChange={(event) => {
            if (event.target.checked) setActiveUrl(url);
            updateSelection(singleImage
              ? (event.target.checked ? [url] : [])
              : (event.target.checked ? [...selected, url] : selected.filter((item) => item !== url)));
          }}
        />
        <span className="media-option__preview"><span className="media-option__video">Добавлено ранее</span></span>
        <span className="media-option__name">{url}</span>
        <small>Ссылка вне медиатеки</small>
      </label>
    );
  }

  if (productPhoto) {
    const activeFile = availableFiles.find((file) => file.url === active);
    const activeIsVideo = activeFile ? activeFile.type.startsWith('video/') : /\.(mp4|webm|mov)(?:[?#]|$)/i.test(active || '');
    const libraryFiles = availableFiles.map((file) => renderMediaOption({ file }));
    const unlistedFiles = unlisted.map((url) => renderMediaOption({ url }));
    return <fieldset className="editor-fieldset media-picker media-picker--product">
      <legend>{label}</legend>
      {help && <p className="field-help">{help}</p>}
      <div className="product-gallery__stage" aria-live="polite">
        {active ? activeIsVideo
          ? <video src={mediaSource(active)} controls playsInline preload="metadata" aria-label="Выбранное видео товара" />
          : failedActiveUrl === active ? <span>Фото недоступно. Уберите его или выберите другое.</span> : <img src={mediaSource(active)} alt="Выбранное фото товара" onError={() => setFailedActiveUrl(active)} />
          : <span>Фото ещё не добавлено</span>}
      </div>
      {selected.length > 0 && <div className="product-gallery__items" aria-label="Фотографии товара">
        {selected.map((url, index) => {
          const file = availableFiles.find((item) => item.url === url);
          const isVideo = file ? file.type.startsWith('video/') : /\.(mp4|webm|mov)(?:[?#]|$)/i.test(url);
          return <div className="product-gallery__item" key={url}>
            <button type="button" className={'product-gallery__thumbnail' + (active === url ? ' is-active' : '')} onClick={() => setActiveUrl(url)} aria-label={`Показать ${file?.name || 'фото товара'}`} aria-pressed={active === url}>
              {isVideo ? <span>Видео</span> : <MediaImage src={url} />}
            </button>
            {index === 0 ? <span className="product-gallery__label">Главное фото</span> : <button type="button" className="product-gallery__make-main" onClick={() => { updateSelection([url, ...selected.filter((item) => item !== url)]); setActiveUrl(url); }}>Сделать главным</button>}
            <button type="button" className="product-gallery__remove" onClick={() => updateSelection(selected.filter((item) => item !== url))}>Убрать</button>
          </div>;
        })}
      </div>}
      <div className="media-picker__toolbar">
        <label className="media-upload-button"><span>{uploading ? 'Загружаем…' : 'Добавить фото'}</span><input type="file" accept={mediaTypes} disabled={uploading} onChange={addFile} /></label>
        <small>JPG, PNG, WebP до 25 МБ; MP4 и WebM до 100 МБ</small>
      </div>
      <details className="product-gallery__library">
        <summary>Выбрать из медиатеки{availableFiles.length ? ` · ${availableFiles.length}` : ''}</summary>
            {libraryFiles.length || unlistedFiles.length
          ? <div className="media-grid">{libraryFiles}{unlistedFiles}</div>
          : <p className="media-empty">В медиатеке пока нет файлов.</p>}
      </details>
    </fieldset>;
  }

  return (
    <fieldset className="editor-fieldset media-picker">
      <legend>{label}</legend>
      <p className="field-help">{help}</p>
      {previewImage && <div className="media-picker__featured"><img src={mediaSource(previewImage)} alt="Выбранное изображение" /><span>Первое выбранное фото</span>{productPhoto && <button className="media-remove-selected" type="button" onClick={() => updateSelection(selected.filter((url) => url !== previewImage))}>Убрать это фото из товара</button>}</div>}
      <div className="media-picker__toolbar">
        <label className="media-upload-button">
          <span>{uploading ? 'Загружаем…' : productPhoto ? 'Добавить фото или видео' : 'Загрузить фото или видео'}</span>
          <input type="file" accept={singleImage ? imageTypes : mediaTypes} disabled={uploading} onChange={addFile} />
        </label>
        <small>{singleImage ? 'JPG, PNG или WebP · до 25 МБ; фото автоматически приводится к WebP' : 'JPG, PNG, WebP до 25 МБ; MP4 и WebM до 100 МБ'}</small>
      </div>
      {visibleFiles.length || unlisted.length ? (
        <div className="media-grid">
          {visibleFiles.map((file) => renderMediaOption({ file }))}
          {unlisted.map((url) => renderMediaOption({ url }))}
        </div>
      ) : <p className="media-empty">Нет прикреплённых файлов. Загрузите файл или выберите из загруженных.</p>}
      {otherFiles.length > 0 && <details className="expandable-list__more">
        <summary>Показать все загруженные файлы ({otherFiles.length})</summary>
        <div className="media-grid expandable-list__items">
          {otherFiles.map((file) => renderMediaOption({ file }))}
        </div>
      </details>}
    </fieldset>
  );
}

function SlugListField({ value = [], label, options = [], onChange }) {
  const [input, setInput] = useState(value.join(', '));
  return <FormField label={label} help="Выберите из списка или укажите адреса через запятую. Удалите адрес, чтобы снять связь.">
    <select aria-label={'Добавить в поле «' + label + '»'} value="" onChange={event => {
      if (!event.target.value) return;
      const next = [...value, event.target.value];
      setInput(next.join(', '));
      onChange(next);
    }}>
      <option value="">Добавить из списка</option>
      {options.filter(item => !value.includes(item.slug)).map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
    </select>
    <input value={input} onChange={(event) => { const next = event.target.value; setInput(next); onChange(next.split(',').map((item) => item.trim()).filter(Boolean)); }} />
  </FormField>;
}

function StructuredFields({ section, choices, edit, setEdit, categories, tags, specifications, mediaFiles, onUpload, onDeleteMedia, onOpenCategory }) {
  const payload = edit.payload;
  const set = (key, value) => setEdit({ ...edit, payload: { ...payload, [key]: value } });
  const text = (key, label, options = {}) => (
    <FormField key={key} label={label} help={options.help}>
      {options.multiline
        ? <textarea rows={options.rows || 4} placeholder={options.placeholder} value={payload[key] || ''} onChange={(event) => set(key, event.target.value)} />
        : <input type={options.type || 'text'} placeholder={options.placeholder} value={options.type === 'date' ? (payload[key] || '').slice(0, 10) : payload[key] ?? ''} onChange={(event) => set(key, event.target.value)} />}
    </FormField>
  );
  const json = (key, label, help) => {
    const variantParts = key.startsWith('variant-') ? key.split('-') : null;
    const value = variantParts
      ? payload.variants?.[Number(variantParts.at(-1))]?.[variantParts[1]]
      : payload[key];

    return (
      <details className="advanced-json" key={key}>
        <summary>{label}</summary>
        <small>{help}</small>
        <textarea
          rows="7"
          value={edit.invalidJson === key ? edit.invalidJsonText : JSON.stringify(value ?? {}, null, 2)}
          onChange={(event) => {
            try {
              const nextValue = JSON.parse(event.target.value);
              if (variantParts) {
                const variants = [...(payload.variants || [])];
                const index = Number(variantParts.at(-1));
                variants[index] = { ...variants[index], [variantParts[1]]: nextValue };
                set('variants', variants);
              } else {
                set(key, nextValue);
              }
              setEdit((current) => ({ ...current, invalidJson: null, invalidJsonText: '' }));
            } catch {
              setEdit({ ...edit, invalidJson: key, invalidJsonText: event.target.value });
            }
          }}
        />
      </details>
    );
  };

  const slugList = (key, label) => <SlugListField key={`${edit.id || 'new'}-${key}`} value={payload[key]} options={choices[key]} label={label} onChange={(value) => set(key, value)} />;

  if (section === 'faqs') {
    const [targetType, targetSlug = ''] = (payload.target || 'home').split(':');
    return <>
      {text('answer', 'Ответ', { multiline: true, rows: 5 })}
      <FormField label="Где показать"><select value={targetType} onChange={(event) => set('target', event.target.value === 'home' ? 'home' : `${event.target.value}:`)}><option value="home">Главная страница</option><option value="category">Категория оборудования</option><option value="product">Карточка товара</option></select></FormField>
      {targetType !== 'home' && <FormField label="Адрес категории или товара" help="Выберите страницу, на которой нужен этот ответ.">
        <select required value={targetSlug} onChange={event => set('target', `${targetType}:${event.target.value}`)}>
          <option value="">Выберите страницу</option>
          {(targetType === 'category' ? catalogGroups : choices.productSlugs || []).map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
        </select></FormField>}
    </>;
  }

  if (section === 'articles') return <>
    {text('excerpt', 'Анонс', { multiline: true, rows: 3 })}
    {text('body', 'Текст статьи', { multiline: true, rows: 18, help: 'Абзацы разделяйте пустой строкой, подзаголовки начинайте с ##. Для таблиц используйте строки с |. Фото — ![описание](/media/имя-файла).' })}
    <MediaSelector label="Обложка" help="Выберите одно изображение." singleImage mediaFiles={mediaFiles} value={payload.cover ? [payload.cover] : []} onChange={(value) => set('cover', value[0] || '')} onUpload={onUpload} onDeleteMedia={onDeleteMedia} />
    {text('coverAlt', 'Описание обложки')}
    <div className="editor-grid">{text('author', 'Автор или организация')}{text('reviewer', 'Проверил')}{text('publishedAt', 'Дата публикации', { type: 'date' })}</div>
    <div className="editor-grid">{text('seoTitle', 'Заголовок для поиска')}{text('seoDescription', 'Описание для поиска', { multiline: true, rows: 3 })}</div>
    {slugList('productSlugs', 'Связанные товары')}{slugList('categorySlugs', 'Связанные категории')}{slugList('workSlugs', 'Связанные проекты')}
    <details className="product-block product-disclosure"><summary>Предпросмотр текста</summary><article><h2>{edit.title || 'Название статьи'}</h2><p>{payload.excerpt}</p><ArticleBody body={payload.body || ''} /></article></details>
  </>;

  if (section === 'products') {
    const variants = payload.variants || [];
    const characteristicCount = Object.keys(payload.characteristics || {}).length;
    const passportName = mediaFiles.find((file) => file.url === payload.passport)?.name || payload.passport?.split('/').pop();
    const updateVariant = (index, field, value) => set('variants', variants.map((variant, itemIndex) => itemIndex === index ? { ...variant, [field]: value } : variant));

    return (
      <>
        <div className="product-primary-grid">
          <section className="product-block product-panel-fields" id="product-basic">
            <FormField label="Название товара *"><input required value={edit.title} onChange={(event) => setEdit({ ...edit, title: event.target.value, slug: !edit.id ? slugify(event.target.value) : edit.slug })} /></FormField>
            {!variants.length
              ? <FormField label="Цена, ₽" help={payload.priceRub == null || payload.priceRub === '' ? 'По запросу' : undefined}><input type="number" min="0" step="1" value={payload.priceRub ?? ''} onChange={(event) => set('priceRub', event.target.value === '' ? null : Number(event.target.value))} /></FormField>
              : <div className="product-price-summary"><span>Цена вариантов</span><strong>{productCatalogDetails({ payload }).price == null ? 'Добавьте цену варианта' : `от ${new Intl.NumberFormat('ru-RU').format(productCatalogDetails({ payload }).price)} ₽`}</strong></div>}
            <ProductCategorySelector categories={categories} selected={payload.categoryIds || []} onChange={(value) => set('categoryIds', value)} />
          </section>
          <section className="product-block product-panel-fields" id="product-media">
            <MediaSelector label="Фотографии" help="Первое фото показывается в каталоге." productPhoto mediaFiles={mediaFiles} value={payload.media} onChange={(value) => set('media', value)} onUpload={onUpload} onDeleteMedia={onDeleteMedia} />
          </section>
          <section className="product-block product-panel-fields product-description" id="product-description">
            {text('description', 'Описание товара', { multiline: true, placeholder: 'Для чего подходит оборудование и чем оно полезно?' })}
          </section>
        </div>
        <details className="product-block product-disclosure product-preview-disclosure">
          <summary><span><strong>Как выглядит на сайте</strong><small>Предпросмотр карточки в каталоге</small></span></summary>
          <ProductLivePreview edit={edit} />
        </details>
        <details className="product-block product-disclosure"><summary>Поисковое описание</summary>{text('seoTitle', 'Заголовок для поиска')}{text('seoDescription', 'Описание для поиска', { multiline: true, rows: 3 })}</details>
        <p className="product-optional-heading">Дополнительно — заполните, если нужно</p>
        <details className="product-block product-disclosure" id="product-characteristics">
        <summary><span><strong>Характеристики</strong><small>{characteristicCount ? formatCount(characteristicCount, ['параметр', 'параметра', 'параметров']) : 'Мощность, производительность и другие параметры'}</small></span></summary>
        <CharacteristicFields specifications={specifications} value={payload.characteristics || {}} onChange={(value) => set('characteristics', value)} />
        </details>
        <details className="product-block product-disclosure" id="product-variants">
          <summary><span><strong>Варианты товара</strong><small>{variants.length ? formatCount(variants.length, ['вариант', 'варианта', 'вариантов']) : 'Если товар бывает в разных исполнениях'}</small></span></summary>
          <div className="variant-section"><div className="variant-head">
            <div><h3>Варианты товара</h3><p>У каждого варианта свой адрес страницы, цена и артикул.</p></div>
            <button type="button" onClick={() => set('variants', [...variants, { name: '', slug: '', priceRub: '', article: '', characteristics: {}, media: [] }])}>Добавить вариант</button>
          </div>
          {!variants.length && <p className="empty-state">Если у товара несколько исполнений, добавьте варианты с отдельными ценами.</p>}
          <ExpandableList items={variants} renderItem={(variant, index) => (
            <fieldset className="editor-fieldset variant-editor" key={index}>
              <legend>Вариант {index + 1}</legend>
              <button type="button" className="remove-variant" onClick={() => set('variants', variants.filter((_, itemIndex) => itemIndex !== index))}>Удалить</button>
              <div className="editor-grid">
                <FormField label="Название варианта" help="Например, производительность или комплектация.">
                  <input value={variant.name || ''} onChange={(event) => updateVariant(index, 'name', event.target.value)} />
                </FormField>
                <FormField label="Адрес страницы *" help="Укажите короткое название латиницей, например model-100.">
                  <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={variant.slug || ''} onChange={(event) => updateVariant(index, 'slug', event.target.value.toLowerCase())} />
                </FormField>
                <FormField label="Цена, ₽ *" help="Укажите цену этого варианта. В каталоге покажем наименьшую цену.">
                  <input required type="number" min="0" step="1" value={variant.priceRub ?? ''} onChange={(event) => updateVariant(index, 'priceRub', event.target.value === '' ? '' : Number(event.target.value))} />
                </FormField>
                <FormField label="Артикул">
                  <input value={variant.article || ''} onChange={(event) => updateVariant(index, 'article', event.target.value)} />
                </FormField>
              </div>
              <FormField label="Заголовок варианта для поиска"><input value={variant.seoTitle || ''} onChange={(event) => updateVariant(index, 'seoTitle', event.target.value)} /></FormField>
              <FormField label="Описание варианта для поиска"><textarea rows={3} value={variant.seoDescription || ''} onChange={(event) => updateVariant(index, 'seoDescription', event.target.value)} /></FormField>
              <CharacteristicFields specifications={specifications} value={variant.characteristics || {}} onChange={(value) => updateVariant(index, 'characteristics', value)} />
              <MediaSelector
                label="Фото и видео варианта"
                help="Если ничего не выбрать, вариант будет использовать общую галерею товара."
                mediaFiles={mediaFiles}
                value={variant.media}
                onChange={(value) => updateVariant(index, 'media', value)}
                onUpload={onUpload}
                onDeleteMedia={onDeleteMedia}
              />
            </fieldset>
          )} />
          </div>
        </details>
        <details className="product-block product-disclosure" id="product-passport">
          <summary><span><strong>Паспорт оборудования</strong><small>{payload.passport ? passportName : 'Можно добавить PDF-файл'}</small></span></summary>
        <fieldset className="editor-fieldset">
          <legend>Паспорт оборудования</legend>
          <p className="field-help">PDF-файл до 25 МБ. Название сформируется автоматически по названию товара.</p>
          {payload.passport && <div className="inline-row"><a href={mediaSource(payload.passport)} target="_blank" rel="noreferrer">Открыть прикреплённый паспорт</a><button type="button" onClick={() => set('passport', '')}>Убрать</button></div>}
          <label className="media-upload-button"><span>{payload.passport ? 'Заменить PDF' : 'Загрузить PDF'}</span><input type="file" accept="application/pdf,.pdf" onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            const uploaded = await onUpload(file);
            if (uploaded?.url && uploaded.type === 'application/pdf') setEdit((current) => ({ ...current, payload: { ...current.payload, passport: uploaded.url } }));
          }} /></label>
        </fieldset>
        </details>
        <details className="product-block product-disclosure" id="product-additional">
          <summary><span><strong>Дополнительные настройки</strong><small>Адрес страницы, теги и размещение товара</small></span></summary>
          <FormField label="Адрес страницы *" help="Создаётся автоматически. Латиницей, без пробелов."><input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={edit.slug} onChange={(event) => setEdit({ ...edit, slug: event.target.value })} /></FormField>
        {!variants.length && <label className="check-line"><input type="checkbox" checked={payload.priceIsFrom !== false} onChange={(event) => set('priceIsFrom', event.target.checked)} /><span>Показывать цену с «от»</span></label>}
        <label className="check-line">
          <input type="checkbox" checked={payload.featuredOnHome === true} onChange={(event) => set('featuredOnHome', event.target.checked)} />
          <span><strong>Показывать на главной</strong><small>В блок попадут до шести опубликованных товаров с фото.</small></span>
        </label>
        <fieldset className="editor-fieldset">
          <legend>Теги</legend>
          <p className="field-help">Теги помогают объединять товары по общим признакам.</p>
          {tags.length ? <ExpandableList items={tags} renderItem={(tag) => (
            <label className="check-line check-line--compact" key={tag.id}>
              <input type="checkbox" checked={(payload.tagIds || []).includes(tag.id)} onChange={(event) => set('tagIds', event.target.checked ? [...(payload.tagIds || []), tag.id] : (payload.tagIds || []).filter((id) => id !== tag.id))} />
              <span>{tag.title}</span>
            </label>
          )} /> : <small>Сначала добавьте теги.</small>}
        </fieldset>
        <FormField label="Порядок в списке" help="Чем меньше число, тем выше товар в списке."><input type="number" value={edit.sortOrder} onChange={(event) => setEdit({ ...edit, sortOrder: event.target.value })} /></FormField>
        </details>
      </>
    );
  }

  if (section === 'categories') {
    return (
      <>
        {edit.id && <details className="advanced-json"><summary>Расположение категории</summary>
          <FormField label="Родительская категория"><select value={payload.parentId ?? ''} onChange={(event) => set('parentId', event.target.value ? Number(event.target.value) : null)}><option value="">Верхний уровень</option>{categories.filter((category) => category.id !== edit.id).map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select></FormField>
        </details>}
        <fieldset className="editor-fieldset">
          <legend>Подкатегории</legend>
          {!edit.id ? <small>Сначала сохраните категорию, затем добавьте подкатегории.</small> : <>
            {categories.filter((category) => category.payload?.parentId === edit.id).map((category) => <div className="inline-row" key={category.id}><span>{category.title}</span><button type="button" onClick={() => onOpenCategory(category)}>Открыть</button></div>)}
            <button type="button" onClick={() => onOpenCategory(null, edit.id)}>Добавить подкатегорию</button>
          </>}
        </fieldset>
      </>
    );
  }

  if (section === 'specifications') {
    return (
      <>
        <FormField label="Тип значения" help="Выберите число для характеристик с единицей измерения, например мощности.">
          <select value={payload.valueType || 'text'} onChange={(event) => setEdit({ ...edit, payload: { ...payload, valueType: event.target.value, filterMode: event.target.value === 'range' ? 'range' : 'values' } })}>
            <option value="text">Текст</option>
            <option value="number">Число</option>
            <option value="range">Диапазон чисел</option>
          </select>
        </FormField>
        {text('unit', 'Единица измерения', { placeholder: 'Например, кВт', help: 'Оставьте пустым для текстовых характеристик.' })}
        {payload.valueType === 'number' && <FormField label="Способ фильтрации" help="Задайте диапазон для чисел или выбор готовых значений.">
          <select value={payload.filterMode || 'values'} onChange={(event) => set('filterMode', event.target.value)}>
            <option value="values">Готовые значения</option>
            <option value="range">Диапазон «от — до»</option>
          </select>
        </FormField>}
      </>
    );
  }

  if (section === 'reviews') {
    return (
      <>
        {text('authorName', 'Имя автора', { placeholder: 'Как подписать отзыв?' })}
        {text('text', 'Текст отзыва', { multiline: true, help: 'Публикуйте текст с согласия автора.' })}
      </>
    );
  }

  if (section === 'services' || section === 'works') {
    const isWork = section === 'works';
    const stages = isWork ? (Array.isArray(payload.stages) ? payload.stages : parseWorkStages(payload.content)) : [];
    const updateStage = (index, key, value) => set('stages', stages.map((stage, stageIndex) => stageIndex === index ? { ...stage, [key]: value } : stage));
    const moveStage = (index, direction) => {
      const nextStages = [...stages];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= nextStages.length) return;
      [nextStages[index], nextStages[targetIndex]] = [nextStages[targetIndex], nextStages[index]];
      set('stages', nextStages);
    };

    return (
      <>
        <section className="product-block editor-group">
          <div className="product-block__heading"><h3>Описание</h3><p>Расскажите о содержании страницы.</p></div>
          {text('description', 'Краткое описание', { multiline: true, rows: 3, help: 'Этот текст используется в списке раздела.' })}
          {!isWork && text('content', 'Описание направления', { multiline: true, help: 'Подробное описание проектирования, изготовления или поставки.' })}
          {slugList('productSlugs', 'Связанные товары')}
        </section>
        <section className="product-block editor-group">
          <div className="product-block__heading"><h3>Фото и видео</h3><p>Добавьте материалы, которые увидят посетители сайта.</p></div>
          <MediaSelector label={isWork ? 'Фото и видео проекта' : 'Фото и видео направления'} help={isWork ? 'Добавьте материалы проекта или изготовленного оборудования.' : 'Добавьте изображения, которые поясняют направление.'} mediaFiles={mediaFiles} value={payload.media} onChange={(value) => set('media', value)} onUpload={onUpload} onDeleteMedia={onDeleteMedia} />
        </section>
        {isWork && <section className="product-block editor-group"><div className="product-block__heading"><h3>Этапы проекта</h3><p>При необходимости добавьте этапы и фотографии.</p></div>
          <fieldset className="editor-fieldset work-stages-editor">
            <legend>Этапы проекта</legend>
            <p className="field-help">Укажите этапы проектирования или изготовления и добавьте относящиеся к ним фото. Порядок этапов можно менять.</p>
            {stages.map((stage, index) => (
              <fieldset className="editor-fieldset work-stage-editor" key={stage.id || index}>
                <legend>Этап {index + 1}</legend>
                <FormField label="Описание этапа" help="Опишите, что сделали на этом этапе.">
                  <textarea
                    rows={3}
                    value={stage.description || ''}
                    onChange={(event) => updateStage(index, 'description', event.target.value)}
                  />
                </FormField>
                <MediaSelector
                  label="Фото этапа"
                  help="Выберите или загрузите фото, относящееся к этому этапу."
                  mediaFiles={mediaFiles}
                  value={stage.image ? [stage.image] : []}
                  onChange={(value) => updateStage(index, 'image', value[0] || '')}
                  onUpload={onUpload}
                  onDeleteMedia={onDeleteMedia}
                  singleImage
                />
                <div className="inline-row work-stage-editor__actions">
                  <button type="button" disabled={index === 0} onClick={() => moveStage(index, -1)}>Выше</button>
                  <button type="button" disabled={index === stages.length - 1} onClick={() => moveStage(index, 1)}>Ниже</button>
                  <button type="button" onClick={() => set('stages', stages.filter((_, stageIndex) => stageIndex !== index))}>Удалить этап</button>
                </div>
              </fieldset>
            ))}
            <button type="button" onClick={() => set('stages', [...stages, { description: '', image: '' }])}>Добавить этап</button>
          </fieldset>
        </section>}
      </>
    );
  }

  if (section === 'contacts') {
    return (
      <>
        <section className="product-block editor-group"><div className="product-block__heading"><h3>Основные контакты</h3><p>Телефон, почта, адрес и часы работы компании.</p></div>
        {text('phone', 'Телефон', { placeholder: '+7 (___) ___-__-__', help: 'Номер, по которому клиент сможет связаться с компанией.' })}
        {text('email', 'Электронная почта', { type: 'email', placeholder: 'info@example.ru', help: 'Адрес для обращений с сайта.' })}
        {text('address', 'Адрес', { placeholder: 'Город, улица, дом' })}
        {text('workHours', 'Часы работы', { placeholder: 'Пн–Пт, 09:00–18:00' })}
        </section><section className="product-block editor-group"><div className="product-block__heading"><h3>Мессенджеры</h3><p>Ссылки для связи с компанией.</p></div>
        {text('max', 'Ссылка на MAX', { type: 'url', placeholder: 'https://max.ru/...' })}
        {text('whatsapp', 'Ссылка на WhatsApp', { type: 'url', placeholder: 'https://wa.me/79221234567', help: 'Укажите ссылку wa.me с номером в международном формате без знака «+» и пробелов.' })}
        {text('telegram', 'Ссылка на Telegram', { type: 'url', placeholder: 'https://t.me/...' })}
        </section><section className="product-block editor-group"><fieldset className="editor-fieldset">
          <legend>Юридическая информация</legend>
          <p className="field-help">Заполненные данные будут показаны в подвале сайта, если контакт опубликован.</p>
          {text('legalName', 'Полное наименование организации', { placeholder: 'Общество с ограниченной ответственностью «Название»' })}
          {text('inn', 'ИНН', { placeholder: '10 цифр', help: 'ИНН юридического лица — 10 цифр.' })}
          {text('ogrn', 'ОГРН', { placeholder: '13 цифр', help: 'ОГРН юридического лица — 13 цифр.' })}
          {text('legalAddress', 'Юридический адрес', { placeholder: 'Адрес из ЕГРЮЛ' })}
        </fieldset></section>
      </>
    );
  }

  if (section === 'tags') {
    return <p className="editor-help">Тег связывается с товарами в форме каталога и помогает посетителю сузить список.</p>;
  }

  return null;
}

function PasswordSettings({ mode = 'password' }) {
  const changingUsername = mode === 'username';
  const [step, setStep] = useState('request');
  const [code, setCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!changingUsername && step === 'password' && newPassword !== confirmation) return setError('Новые пароли не совпадают.');
    setBusy(true);
    try {
      const action = step === 'request' ? 'code' : step === 'code' ? 'verify' : 'change';
      const body = step === 'code' ? { code } : step === 'password' ? (changingUsername ? { currentPassword, newUsername: newPassword } : { currentPassword, newPassword }) : { purpose: mode };
      const response = await fetch(`${authApi}/${step === 'password' && changingUsername ? 'username' : 'password'}/${action}`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось выполнить запрос.');
      if (step === 'request') setStep('code');
      else if (step === 'code') { setCode(''); setStep('password'); }
      else { setCurrentPassword(''); setNewPassword(''); setConfirmation(''); setStep('done'); }
    } catch (requestError) { setError(requestError.message || 'Не удалось связаться с сервером.'); }
    finally { setBusy(false); }
  }

  if (step === 'done') return <div className="editor-card"><h2>{changingUsername ? 'Логин изменён' : 'Пароль изменён'}</h2><p>Для безопасности выполнен выход из всех сеансов.</p><a href="/admin/login">{changingUsername ? 'Войти с новым логином' : 'Войти с новым паролем'}</a></div>;
  return <form className="editor-card" onSubmit={submit}>
    <h2>{changingUsername ? 'Смена логина' : 'Смена пароля'}</h2>
    {step === 'request' && <p>Отправим код подтверждения на почту, настроенную для уведомлений сайта.</p>}
    {step === 'code' && <><p>Введите шестизначный код из письма. Он действует 10 минут.</p><FormField label="Код из письма"><input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} /></FormField></>}
    {step === 'password' && <><PasswordInput label="Текущий пароль" required autoComplete="current-password" maxLength={256} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />{changingUsername ? <FormField label="Новый логин" help="От 3 до 64 символов: латинские буквы, цифры и знаки . _ -"><input required autoComplete="username" minLength={3} maxLength={64} pattern="[A-Za-z0-9._\-]{3,64}" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></FormField> : <><PasswordInput label="Новый пароль" help="От 12 до 256 символов: латинские буквы, цифры и знаки !@#$%^&*()_+-=[]{};:,.?" required autoComplete="new-password" minLength={12} maxLength={256} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><PasswordInput label="Повторите новый пароль" required autoComplete="new-password" minLength={12} maxLength={256} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></>}</>}

    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="editor-actions"><button className="admin-primary" disabled={busy}>{busy ? 'Подождите…' : step === 'request' ? 'Отправить код' : step === 'code' ? 'Подтвердить код' : changingUsername ? 'Изменить логин' : 'Изменить пароль'}</button>{step !== 'request' && <button type="button" disabled={busy} onClick={() => { setStep('request'); setCode(''); setCurrentPassword(''); setNewPassword(''); setConfirmation(''); setError(''); }}>Начать заново</button>}</div>
  </form>;
}

function PrivacyPolicySettings() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(api + '/privacy-policy', { credentials: 'include', signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data) => { setText(data.text); setLoaded(true); })
      .catch((error) => { if (error.name !== 'AbortError') setMessage('Не удалось загрузить политику.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  async function savePolicy(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(api + '/privacy-policy', { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || 'Не удалось сохранить политику.'); }
      setMessage('Политика сохранена и опубликована.');
    } catch (error) { setMessage(error.message || 'Не удалось сохранить политику.'); }
    finally { setBusy(false); }
  }
  return <form className="editor-card" onSubmit={savePolicy}>
    <div className="editor-card__heading"><h2>Политика обработки персональных данных</h2></div>
    <FormField label="Текст политики" help="Текст будет опубликован на странице политики. Переносы строк сохраняются.">
      <textarea rows={20} required value={text} onChange={(event) => setText(event.target.value)} disabled={!loaded} />
    </FormField>
    {message && <p role="status">{message}</p>}
    <div className="editor-actions"><button className="admin-primary" disabled={loading || !loaded || busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button></div>
  </form>;
}

function MaintenanceSettings() {
  const [enabled, setEnabled] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    fetch(api + '/maintenance', { credentials: 'include' }).then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then((data) => setEnabled(data.enabled)).catch(() => setMessage('Не удалось загрузить состояние режима.'));
  }, []);
  async function toggle() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(api + '/maintenance', { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !enabled }) });
      if (!response.ok) throw new Error();
      setEnabled((await response.json()).enabled);
    } catch { setMessage('Не удалось изменить состояние режима. Попробуйте ещё раз.'); }
    finally { setBusy(false); }
  }
  return <section className="editor-card">
    <div className="editor-card__heading"><div><h2>Режим технического обслуживания</h2><p>Посетители увидят сообщение о временной недоступности сайта. Админ-панель продолжит работать.</p></div></div>
    <p role="status">{enabled === null ? 'Загрузка состояния…' : enabled ? 'Режим включён — сайт закрыт для посетителей.' : 'Режим выключен — сайт доступен посетителям.'}</p>
    {message && <p role="alert">{message}</p>}
    <div className="editor-actions"><button type="button" className="admin-primary" onClick={toggle} disabled={enabled === null || busy}>{busy ? 'Сохраняем…' : enabled ? 'Выключить режим' : 'Включить режим'}</button></div>
  </section>;
}

export default function AdminDashboard({ username, productId = null, requestId = null, initialSection }) {
  const [section, setSection] = useState(modules.some(([id]) => id === initialSection) || ['overview', 'username', 'password'].includes(initialSection) ? initialSection : 'products');
  const [productSearch, setProductSearch] = useState('');
  const [productFilter, setProductFilter] = useState('all');
  const [rows, setRows] = useState([]);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reqs, setReqs] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [overviewRequests, setOverviewRequests] = useState([]);
  const [overviewDrafts, setOverviewDrafts] = useState([]);
  const [overviewRequestError, setOverviewRequestError] = useState('');
  const [overviewDraftError, setOverviewDraftError] = useState('');
  const [mailStatus, setMailStatus] = useState(null);
  const [notice, setNotice] = useState('');
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [specifications, setSpecifications] = useState([]);
  const [mediaFiles, setMediaFiles] = useState([]);
  const [choices, setChoices] = useState({});
  const [mediaStorage, setMediaStorage] = useState(null);
  const editorRef = useRef(null);
  const adminErrorRef = useRef(null);
  const scrollEditorOnOpen = useRef(false);
  const originalProductEdit = useRef('');
  const skipUnloadPrompt = useRef(false);

  async function load(contactId = null) {
    setError('');
    try {
      const endpoint = section === 'requests' ? api + '/requests' : api + '/content/' + section;
      const response = await fetch(endpoint, { credentials: 'include' });
      if (!response.ok) throw new Error('Не удалось загрузить раздел.');
      const data = await response.json();
      if (section === 'requests') setReqs(data);
      else {
        setRows(data);
        if (section === 'products' && productId) {
          const row = data.find((item) => String(item.id) === productId);
          if (productId === 'new' || row) open(row || null);
          else setError('Товар не найден.');
        }
        if (section === 'contacts') {
          const row = data.find((item) => item.id === contactId) || data[0];
          setEdit(row
            ? { id: row.id, title: row.title, slug: row.slug, payload: { ...emptyPayload('contacts'), ...(row.payload || {}) }, published: row.published, sortOrder: row.sort_order }
            : { title: 'Контакты', slug: 'contacts', payload: emptyPayload('contacts'), published: true, sortOrder: 0 });
        }
      }
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  async function loadOverview() {
    const read = async (path, message) => {
      const response = await fetch(api + path, { credentials: 'include' });
      if (!response.ok) throw new Error(message);
      return response.json();
    };
    fetch(api + '/media-storage', { credentials: 'include' }).then((response) => response.ok ? response.json() : null).then(setMediaStorage).catch(() => setMediaStorage(null));
    const [requests, products] = await Promise.allSettled([
      read('/requests', 'Не удалось загрузить заявки.'),
      read('/content/products', 'Не удалось загрузить товары.'),
    ]);
    if (requests.status === 'fulfilled') {
      setOverviewRequests(requests.value.slice(0, 5));
      setOverviewRequestError('');
    } else {
      setOverviewRequests([]);
      setOverviewRequestError(requests.reason.message || 'Не удалось загрузить заявки.');
    }
    if (products.status === 'fulfilled') {
      setOverviewDrafts(products.value.filter((product) => !product.published).slice(0, 5));
      setOverviewDraftError('');
    } else {
      setOverviewDrafts([]);
      setOverviewDraftError(products.reason.message || 'Не удалось загрузить товары.');
    }
  }

  async function loadLookups() {
    try {
      const types = ['categories', 'tags', 'specifications'];
      const lookupRequests = types.map((type) => fetch(api + '/content/' + type, { credentials: 'include' }));
      const needsMedia = ['products', 'services', 'works', 'articles'].includes(section);
      if (needsMedia) lookupRequests.push(fetch(api + '/media', { credentials: 'include' }));
      const lists = ['articles', 'faqs', 'works', 'services'].includes(section) ? ['products', ...(section === 'articles' ? ['works'] : [])] : [];
      for (const type of lists) lookupRequests.push(fetch(api + '/content/' + type, { credentials: 'include' }));
      const responses = await Promise.all(lookupRequests);
      const data = await Promise.all(responses.map(async (response) => response.ok ? response.json() : []));
      setCategories(data[0]);
      setTags(data[1]);
      setSpecifications(data[2]);
      setMediaFiles(needsMedia ? data[3] : []);
      const offset = needsMedia ? 4 : 3;
      setChoices({ productSlugs: data[offset] || [], workSlugs: data[offset + 1] || [], categorySlugs: catalogGroups });
    } catch {
      setError('Не удалось загрузить данные для формы.');
    }
  }

  useEffect(() => {
    if (section !== 'products' || productId) return;
    try {
      const message = sessionStorage.getItem('admin-product-notice');
      if (message) { setNotice(message); sessionStorage.removeItem('admin-product-notice'); }
    } catch {}
  }, [section, productId]);

  useEffect(() => {
    setEdit(null);
    if (section === 'overview') {
      setRows([]);
      setReqs([]);
      setError('');
      loadOverview();
    } else if (section === 'requests' || section === 'password' || section === 'username' || section === 'privacy-policy' || section === 'maintenance') {
      setRows([]);
      setReqs([]);
      setError('');
    } else {
      load();
    }
  }, [section]);

  useEffect(() => {
    if (section !== 'requests' || requestId) return;
    let active = true;
    setRequestsLoading(true);
    const refresh = async () => {
      try {
        const response = await fetch(api + '/requests', { credentials: 'include', cache: 'no-store' });
        if (!response.ok) throw new Error('Не удалось загрузить заявки.');
        const data = await response.json();
        if (active) { setReqs(data); setError(''); }
      } catch {
        if (active) setError('Не удалось загрузить заявки.');
      } finally {
        if (active) setRequestsLoading(false);
      }
    };
    refresh();
    const timer = setInterval(refresh, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [section, requestId]);

  useEffect(() => {
    if (section !== 'products' || productId) return;
    try {
      const search = sessionStorage.getItem('admin-product-search');
      const filter = sessionStorage.getItem('admin-product-filter');
      if (search !== null) { setProductSearch(search); sessionStorage.removeItem('admin-product-search'); }
      if (filter !== null) { setProductFilter(filter); sessionStorage.removeItem('admin-product-filter'); }
    } catch {}
  }, [section, productId]);

  useEffect(() => {
    if (section !== 'requests') {
      setMailStatus(null);
      return;
    }
    let active = true;
    const refreshMailStatus = async () => {
      try {
        const response = await fetch(api + '/mail-status', { credentials: 'include' });
        if (!response.ok) throw new Error('status unavailable');
        const status = await response.json();
        if (active) setMailStatus(status);
      } catch {
        if (active) setMailStatus({ state: 'unknown' });
      }
    };
    refreshMailStatus();
    const timer = setInterval(refreshMailStatus, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [section]);

  useEffect(() => {
    if (edit && section !== 'contacts') loadLookups();
  }, [Boolean(edit)]);

  useEffect(() => {
    if (edit && scrollEditorOnOpen.current) {
      scrollEditorOnOpen.current = false;
      editorRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      });
    }
  }, [edit]);

  const productEditor = section === 'products' && Boolean(productId);
  const productDirty = productEditor && edit && JSON.stringify(edit) !== originalProductEdit.current;

  useEffect(() => {
    if (!productDirty) return;
    const warnBeforeLeave = (event) => {
      if (skipUnloadPrompt.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeave);
    return () => window.removeEventListener('beforeunload', warnBeforeLeave);
  }, [productDirty]);

  async function logout() {
    if (!confirmProductExit()) return;
    await fetch(`${authApi}/logout`, { method: 'POST', credentials: 'include' });
    location.assign('/admin/login');
  }

  function open(row, parentId = null) {
    if (section === 'products' && !productId) {
      try {
        sessionStorage.setItem('admin-product-search', productSearch);
        sessionStorage.setItem('admin-product-filter', productFilter);
      } catch {}
      location.assign('/admin/products/' + (row?.id || 'new'));
      return;
    }
    setError('');
    setNotice('');
    scrollEditorOnOpen.current = true;
    const payload = row ? { ...(row.payload || {}) } : { ...emptyPayload(section), ...(section === 'categories' ? { parentId } : {}) };
    if (section === 'works' && !Array.isArray(payload.stages)) payload.stages = parseWorkStages(payload.content);
    const nextEdit = row
      ? { id: row.id, title: row.title, slug: row.slug, payload, published: row.published, sortOrder: row.sort_order }
      : { title: '', slug: '', payload, published: section === 'specifications', sortOrder: 0 };
    if (section === 'products') originalProductEdit.current = JSON.stringify(nextEdit);
    setEdit(nextEdit);
  }

  async function save(event) {
    event.preventDefault();
    const action = event.nativeEvent.submitter?.value;
    const published = section === 'products' && productId && (action === 'draft' || action === 'publish') ? action === 'publish' : edit.published;
    setBusy(true);
    setError('');
    try {
      if (edit.invalidJson) throw new Error('Исправьте JSON в поле расширенных данных.');
      const payload = { ...edit.payload };
      if (section === 'contacts') {
        for (const key of ['legalName', 'inn', 'ogrn', 'legalAddress']) payload[key] = (payload[key] || '').trim();
        if (payload.inn && !/^\d{10}$/.test(payload.inn)) throw new Error('ИНН организации должен содержать 10 цифр.');
        if (payload.ogrn && !/^\d{13}$/.test(payload.ogrn)) throw new Error('ОГРН организации должен содержать 13 цифр.');
      }
      if (section === 'products') {
        const normalizeCharacteristics = (values = {}) => Object.fromEntries(Object.entries(values).map(([name, value]) => {
          const type = specifications.find((specification) => specification.title === name)?.payload?.valueType;
          if (value && typeof value === 'object') {
            const min = value.min === '' ? NaN : Number(value.min);
            const max = value.max === '' ? NaN : Number(value.max);
            if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) throw new Error('Укажите корректные границы диапазона.');
            return [name, { min, max }];
          }
          if (type === 'number' && value !== '') {
            const number = Number(value);
            if (!Number.isFinite(number)) throw new Error('Укажите корректное значение характеристики.');
            return [name, number];
          }
          return [name, value];
        }));
        payload.characteristics = normalizeCharacteristics(payload.characteristics);
        payload.variants = (payload.variants || []).map((variant) => ({ ...variant, priceRub: Number(variant.priceRub), characteristics: normalizeCharacteristics(variant.characteristics) }));
      }
      const body = { slug: edit.slug, title: edit.title, payload, published, sortOrder: edit.sortOrder };
      const response = await fetch(api + '/content/' + section + (edit.id ? '/' + edit.id : ''), {
        method: edit.id ? 'PUT' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не удалось сохранить запись.');
      setNotice('Изменения сохранены.');
      if (section === 'products' && productId) {
        try { sessionStorage.setItem('admin-product-notice', published ? 'Товар сохранён и опубликован на сайте.' : 'Товар сохранён как черновик и не показывается на сайте.'); } catch {}
        skipUnloadPrompt.current = true;
        location.assign('/admin?section=products');
        return;
      }
      if (section !== 'contacts') setEdit(null);
      load(section === 'contacts' ? edit.id : null);
    } catch (saveError) {
      setError(saveError.message);
      if (section === 'products' && productId) requestAnimationFrame(() => {
        const invalid = editorRef.current?.querySelector(':invalid');
        const jsonField = edit.invalidJson ? editorRef.current?.querySelector('.advanced-json textarea') : null;
        const issueGroup = /вариант|артикул/i.test(saveError.message) ? 'product-variants'
          : /характеристик|диапазон|значени/i.test(saveError.message) ? 'product-characteristics'
            : /адрес|ссылк|slug/i.test(saveError.message) ? 'product-additional' : null;
        const details = issueGroup && editorRef.current?.querySelector('#' + issueGroup);
        if (details) details.open = true;
        const target = invalid || jsonField || details?.querySelector('input,textarea,select') || adminErrorRef.current;
        for (let parent = target?.parentElement; parent && parent !== editorRef.current; parent = parent.parentElement) {
          if (parent.tagName === 'DETAILS') parent.open = true;
        }
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove(row) {
    if (!confirm('Удалить «' + row.title + '»?')) return;
    const response = await fetch(api + '/content/' + section + '/' + row.id, { method: 'DELETE', credentials: 'include' });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.error || 'Не удалось удалить запись.');
      return;
    }
    load();
  }

  async function uploadMedia(file) {
    setError('');
    setUploading(true);
    try {
      const response = await fetch(api + '/media', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) },
        body: file,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не удалось загрузить файл.');
      setMediaFiles((current) => [data, ...current]);
      setNotice('Файл загружен и добавлен к записи.');
      return data;
    } catch (uploadError) {
      setError(uploadError.message || 'Не удалось загрузить файл.');
      return null;
    } finally {
      setUploading(false);
    }
  }

  async function deleteMedia(file) {
    if (!confirm(`Удалить файл «${file.name}»? Файл, который используется в записях, удалить нельзя.`)) return;
    setError('');
    try {
      const response = await fetch(`${api}/media/${file.id}`, { method: 'DELETE', credentials: 'include' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не удалось удалить файл.');
      setMediaFiles((current) => current.filter((item) => item.id !== file.id));
      setNotice('Файл удалён из медиатеки.');
    } catch (deleteError) {
      setError(deleteError.message || 'Не удалось удалить файл.');
    }
  }

  async function cleanupMedia() {
    if (!confirm('Удалить все медиафайлы, которые не используются в сохранённых записях? Действие нельзя отменить.')) return;
    setError('');
    try {
      const response = await fetch(api + '/media-cleanup', { method: 'POST', credentials: 'include' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMediaStorage((current) => ({ ...current, bytes: data.bytes }));
      setNotice(`Удалено файлов: ${data.removed}.`);
    } catch (cleanupError) { setError(cleanupError.message || 'Не удалось очистить медиатеку.'); }
  }

  const current = section === 'username' ? 'Смена логина' : section === 'password' ? 'Смена пароля' : modules.find(([id]) => id === section)?.[1] || 'Обзор';
  const isCreating = edit && !edit.id;
  const visibleRows = rows.filter((row) => (section !== 'categories' || !row.payload?.parentId)
    && (section !== 'products' || (row.title.toLocaleLowerCase('ru').includes(productSearch.trim().toLocaleLowerCase('ru'))
      && (productFilter === 'all' || (productFilter === 'published' ? row.published : !row.published)))));
  function confirmProductExit() {
    if (!productDirty || window.confirm('Есть несохранённые изменения. Выйти без сохранения?')) {
      skipUnloadPrompt.current = true;
      return true;
    }
    return false;
  }
  function selectSection(id) {
    if (productId && !confirmProductExit()) return;
    if (productId || requestId) location.assign('/admin?section=' + encodeURIComponent(id));
    else setSection(id);
  }
  function closeEditor() {
    if (productEditor) {
      if (confirmProductExit()) location.assign('/admin?section=products');
      return;
    }
    setEdit(null);
  }
  function addProduct() {
    try { sessionStorage.setItem('admin-product-search', ''); sessionStorage.setItem('admin-product-filter', 'all'); } catch {}
    location.assign('/admin/products/new');
  }

  return (
    <div className="admin-frame">
      <aside className="admin-sidebar">
        <a href="/" className="admin-brand sidebar-brand">
          <img src="/logo-reference.png" alt="" />
          <span>Уралмаш ГОО<small>Админ-панель</small></span>
        </a>
        <p className="nav-caption">Управление сайтом</p>
        <nav className="admin-nav" aria-label="Разделы админ-панели">
          <button className={'nav-item' + (section === 'overview' ? ' active' : '')} onClick={() => selectSection('overview')}>Обзор</button>
          <button className={'nav-item nav-item--primary' + (section === 'requests' ? ' active' : '')} onClick={() => selectSection('requests')}>Заявки</button>
          <button className={'nav-item' + (section === 'products' ? ' active' : '')} onClick={() => selectSection('products')}>Товары</button>
          {navigationGroups.map((group) => <div className="nav-group" key={group.title}>
            <p className="nav-group__title">{group.title}</p>
            {group.items.map((id) => <button key={id} className={'nav-item' + (section === id ? ' active' : '')} onClick={() => selectSection(id)}>{id === 'products' ? 'Товары' : sectionLabel(id)}</button>)}
          </div>)}
        </nav>
        <div className="sidebar-bottom"><span className="status-light" />Доступ: {username}</div>
      </aside>

      <main className="admin-main">
        <header className={'admin-topbar' + (productEditor ? ' admin-topbar--product' : '')}>
          <div className="crumb">Админ-панель <span>/</span> {productEditor ? <><button type="button" className="crumb__link" onClick={closeEditor}>Товары</button><span>/</span>{productId === 'new' ? 'Новый товар' : 'Редактирование товара'}</> : current}</div>
          <div className="account"><span>{username}</span><button onClick={logout}>Выйти</button></div>
        </header>

        <div className="admin-content">
          {!productEditor && <div className="page-heading">
            <div>
              <p className="admin-eyebrow">Управление сайтом</p>
              <h1>{requestId ? 'Заявка' : productEditor ? (productId === 'new' ? 'Новый товар' : 'Редактирование товара') : current}</h1>
              <p>{requestId ? 'Подробности обращения.' : productEditor ? 'Данные товара и его варианты.' : section === 'username' ? 'Подтверждение по почте и смена логина администратора.' : section === 'password' ? 'Подтверждение по почте и смена пароля администратора.' : section === 'overview' ? 'Разделы для управления сайтом.' : section === 'requests' ? 'Обращения посетителей сайта.' : section === 'contacts' ? 'Контактные данные на сайте.' : 'Записи раздела «' + current + '».'}</p>
            </div>
            {requestId ? <a className="catalog-back" href="/admin?section=requests">К заявкам</a> : editable.includes(section) && section !== 'contacts' && <button className="admin-primary add-button" onClick={() => section === 'products' ? addProduct() : open(null)}>{section === 'products' ? 'Добавить товар' : 'Добавить запись'}</button>}
          </div>}

          {error && <div ref={adminErrorRef} className="form-error admin-message" role="alert" tabIndex={-1}>{error}</div>}
          {notice && <div className="admin-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Закрыть уведомление">×</button></div>}

          {(section === 'password' || section === 'username') && <PasswordSettings key={section} mode={section} />}
          {section === 'privacy-policy' && <PrivacyPolicySettings />}
          {section === 'maintenance' && <MaintenanceSettings />}

          {section === 'overview' && (
            <>
              <div className="overview-intro"><div><span>Панель управления</span><h2>Всё необходимое для работы с сайтом</h2><p>Выберите действие или откройте нужный раздел.</p></div></div>
              <div className="overview-actions">
                {[
                  ['requests', 'Посмотреть заявки', 'Обращения посетителей сайта'],
                  ['new-product', 'Добавить товар', 'Новая карточка оборудования'],
                  ['contacts', 'Изменить контакты', 'Телефон, адрес и реквизиты'],
                ].map(([id, title, description]) => <button type="button" className="overview-action" key={id} onClick={() => id === 'new-product' ? addProduct() : selectSection(id)}><span><strong>{title}</strong><small>{description}</small></span></button>)}
              </div>
              {mediaStorage && <section className="overview-work-list media-storage"><div className="overview-work-list__heading"><h2>Медиафайлы: {(mediaStorage.bytes / 1024 / 1024).toFixed(1)} МБ</h2><button type="button" onClick={cleanupMedia}>Удалить неиспользуемые</button></div><p>Занято на сервере, включая превью и обработанные видео.</p></section>}
              <div className="overview-work-grid">
                <section className="overview-work-list">
                  <div className="overview-work-list__heading"><h2>Последние заявки</h2><button type="button" onClick={() => selectSection('requests')}>Все заявки</button></div>
                  {overviewRequestError ? <p className="overview-inline-error" role="alert">{overviewRequestError}</p> : overviewRequests.length ? overviewRequests.map((request) => <a className="overview-work-item" key={request.id} href={'/admin/requests/' + encodeURIComponent(request.id)}><span><strong>{request.unavailable ? 'Данные заявки недоступны' : request.name || 'Без имени'}</strong><small>{request.unavailable ? 'Не удалось расшифровать' : request.phone || 'Телефон не указан'}</small></span><span>Открыть</span></a>) : <p className="overview-empty">Заявок пока нет.</p>}
                </section>
                <section className="overview-work-list">
                  <div className="overview-work-list__heading"><h2>Черновики товаров</h2><button type="button" onClick={() => selectSection('products')}>Каталог</button></div>
                  {overviewDraftError ? <p className="overview-inline-error" role="alert">{overviewDraftError}</p> : overviewDrafts.length ? overviewDrafts.map((product) => <a className="overview-draft" key={product.id} href={'/admin/products/' + encodeURIComponent(product.id)}><ProductThumbnail product={product} /><span><strong>{product.title}</strong><small>{productCatalogDetails(product).price == null ? 'По запросу' : `${productCatalogDetails(product).priceIsFrom ? 'от ' : ''}${new Intl.NumberFormat('ru-RU').format(productCatalogDetails(product).price)} ₽`}</small></span><span className="visibility-status">Скрыт с сайта</span></a>) : <p className="overview-empty">Черновиков пока нет.</p>}
                </section>
              </div>
              <div className="overview-groups">
                {navigationGroups.map((group) => <section className="overview-group" key={group.title}><h3>{group.title}</h3><div>{group.items.map((id) => <button key={id} type="button" onClick={() => selectSection(id)}>{id === 'products' ? 'Товары' : sectionLabel(id)}</button>)}</div></section>)}
              </div>
            </>
          )}

          {edit && (
            <form className="editor-card product-editor" onSubmit={save} ref={editorRef} onKeyDown={(event) => {
              if (!productEditor || event.key !== 'Enter' || event.nativeEvent.isComposing || event.target.tagName !== 'INPUT') return;
              if (event.target.type === 'search') { event.preventDefault(); return; }
              if (!['text', 'number'].includes(event.target.type)) return;
              event.preventDefault();
              if (!busy && !uploading) event.currentTarget.requestSubmit(event.currentTarget.querySelector('.product-default-submit'));
            }} onInvalidCapture={(event) => {
              if (!productEditor) return;
              for (let parent = event.target.parentElement; parent && parent !== event.currentTarget; parent = parent.parentElement) {
                if (parent.tagName === 'DETAILS') parent.open = true;
              }
            }}>
              {productEditor
                ? <div className="editor-card__heading product-heading">
                    <div className="product-heading__title"><button type="button" onClick={closeEditor}>Товары</button><span>/</span><h1>{isCreating ? 'Новый товар' : edit.title || 'Редактирование товара'}</h1></div>
                    <div className={'product-status' + (edit.published ? ' is-published' : '')} role="status"><span className="product-status__dot" /><strong>{edit.published ? 'Опубликован' : 'Черновик'}</strong><span>{edit.published ? 'Показывается на сайте' : 'Скрыт с сайта'}</span></div>
                  </div>
                : <div className="editor-card__heading">
                    <div><h2>{section === 'contacts' ? 'Контактные данные' : isCreating ? 'Новая запись' : 'Редактирование'}</h2>{section !== 'contacts' && <p>Поля со звёздочкой обязательны.</p>}</div>
                    {section !== 'contacts' && <button type="button" onClick={closeEditor}>Закрыть</button>}
                  </div>}
              {section !== 'contacts' && !productEditor && <section className="editor-group product-block">
                <div className="editor-group__title"><h3>Основное</h3><p>Заголовок и адрес страницы записи.</p></div>
                <div className="editor-grid">
                  <FormField label="Название *" help="Отображается в заголовках и списках.">
                    <input required value={edit.title} onChange={(event) => setEdit({ ...edit, title: event.target.value, slug: isCreating ? slugify(event.target.value) : edit.slug })} />
                  </FormField>
                  <FormField label="Адрес страницы *" help="Латиницей, без пробелов. Используется в ссылке.">
                    <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={edit.slug} onChange={(event) => setEdit({ ...edit, slug: event.target.value })} />
                  </FormField>
                </div>
              </section>}

              {section === 'contacts' && rows.length > 1 && <FormField label="Контактные данные">
                <select value={edit.id || ''} onChange={(event) => open(rows.find((row) => row.id === Number(event.target.value)))}>
                  {rows.map((row) => <option key={row.id} value={row.id}>{row.title}{row.published ? '' : ' (черновик)'}</option>)}
                </select>
              </FormField>}
              <section className={'editor-group' + (!['products', 'services', 'works', 'contacts'].includes(section) ? ' product-block' : '')}>
                {!['products', 'services', 'works', 'contacts'].includes(section) && <div className="editor-group__title"><h3>{section === 'categories' ? 'Структура категории' : section === 'specifications' ? 'Настройки характеристики' : section === 'reviews' ? 'Содержание отзыва' : 'Дополнительно'}</h3></div>}
                <StructuredFields
                  choices={choices}
                  section={section}
                  edit={edit}
                  setEdit={setEdit}
                  categories={categories}
                  tags={tags}
                  specifications={specifications}
                  mediaFiles={mediaFiles}
                  onUpload={uploadMedia}
                  onDeleteMedia={deleteMedia}
                  onOpenCategory={(row, parentId) => { if (confirm('При переходе несохранённые изменения категории будут потеряны. Продолжить?')) open(row, parentId); }}
                />
              </section>

              {section !== 'contacts' && !productEditor && <section className="editor-group product-block">
                <div className="editor-group__title"><h3>Публикация</h3><p>Черновики не отображаются на публичном сайте.</p></div>
                <label className="check-line">
                  <input type="checkbox" checked={edit.published} onChange={(event) => setEdit({ ...edit, published: event.target.checked })} />
                  <span><strong>Опубликовано</strong><small>Снимите отметку, чтобы сохранить запись как черновик.</small></span>
                </label>
                <FormField label="Порядок в списке" help="Чем меньше число, тем выше запись в списке.">
                  <input type="number" value={edit.sortOrder} onChange={(event) => setEdit({ ...edit, sortOrder: event.target.value })} />
                </FormField>
              </section>}
              {section === 'contacts' && <section className="product-block editor-group"><div className="editor-group__title"><h3>Публикация</h3></div><label className="check-line"><input type="checkbox" checked={edit.published} onChange={(event) => setEdit({ ...edit, published: event.target.checked })} /><span>Показывать на сайте</span></label></section>}

              <div className="editor-actions">
                {productEditor ? <>
                  <button className="product-default-submit" type="submit" name="action" value={edit.published ? 'publish' : 'draft'} disabled={busy || uploading} tabIndex={-1} aria-hidden="true">Сохранить</button>
                  <button type="button" className="product-actions__cancel" onClick={closeEditor}>Отмена</button>
                  <span className="product-actions__spacer" />
                  {!edit.published && <button type="submit" className="product-actions__secondary" name="action" value="draft" disabled={busy || uploading}>Сохранить черновик</button>}
                  {edit.published && <span className="product-actions__unpublish"><button type="submit" name="action" value="draft" disabled={busy || uploading}>Снять с публикации</button></span>}
                  <button className="admin-primary" type="submit" name="action" value="publish" disabled={busy || uploading}>{busy ? 'Сохраняем…' : uploading ? 'Загружается файл…' : edit.published ? 'Сохранить изменения' : 'Опубликовать'}</button>
                </> : <button className="admin-primary" disabled={busy || uploading}>{busy ? 'Сохраняем…' : uploading ? 'Загружается файл…' : 'Сохранить'}</button>}
                {section !== 'contacts' && !productEditor && <button type="button" onClick={closeEditor}>Отмена</button>}
              </div>
            </form>
          )}

          {section === 'requests' && requestId && <RequestDetail id={requestId} />}
          {section === 'requests' && !requestId && (
            <>
              {mailStatus && <div className={'mail-status mail-status--' + mailStatus.state} role="status">
                {mailStatus.state === 'disabled' && 'Почтовые уведомления выключены.'}
                {mailStatus.state === 'incomplete' && 'Почтовые уведомления включены, настройки SMTP заполнены не полностью. Новые уведомления сохранены в очереди.'}
                {mailStatus.state === 'retry_pending' && `Есть уведомления, ожидающие повторной отправки: ${mailStatus.count}.`}
                {mailStatus.state === 'ready' && 'Настройки уведомлений заполнены; ожидающих повторной отправки нет.'}
                {mailStatus.state === 'unknown' && 'Не удалось проверить состояние почтовых уведомлений.'}
              </div>}
              <div className="request-list">
                {reqs.map((request) => <a className="request-list__item" key={request.id} href={'/admin/requests/' + encodeURIComponent(request.id)}><span><strong>{request.unavailable ? 'Данные заявки недоступны' : request.name || 'Без имени'}</strong><small>{request.unavailable ? 'Не удалось расшифровать' : request.phone || 'Телефон не указан'}</small></span><span className="request-list__action">Открыть заявку</span></a>)}
                {requestsLoading && !reqs.length ? <p className="empty-state" role="status">Загрузка заявок…</p> : !reqs.length && !error && <p className="empty-state">Обращений пока нет.</p>}
              </div>
            </>
          )}

          {editable.includes(section) && section !== 'contacts' && !productEditor && (
            <>
            {section === 'products' && <div className="catalog-controls">
              <label className="catalog-search"><span>Поиск по товарам</span><input type="search" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Название товара" /></label>
              <label className="catalog-status-filter"><span>Публикация</span><select value={productFilter} onChange={(event) => setProductFilter(event.target.value)}><option value="all">Все товары</option><option value="published">Опубликованные</option><option value="draft">Черновики</option></select></label>
            </div>}
            {section === 'products' ? <div className="catalog-list">
              {visibleRows.map((row) => {
                const details = productCatalogDetails(row);
                const price = details.price == null ? 'По запросу' : `${details.priceIsFrom ? 'от ' : ''}${new Intl.NumberFormat('ru-RU').format(details.price)} ₽`;
                return <article className="catalog-row" key={row.id}>
                  <ProductThumbnail product={row} />
                  <div className="catalog-row__body"><strong className="catalog-row__title">{row.title}</strong><div className="catalog-row__meta"><span className="catalog-row__price">{price}</span><span className={'visibility-status' + (row.published ? ' is-published' : '')}>{row.published ? 'Опубликовано' : 'Черновик · скрыт'}</span></div></div>
                  <button type="button" className="catalog-row__edit" onClick={() => open(row)}>Изменить</button>
                </article>;
              })}
              {!visibleRows.length && <p className="empty-state">{rows.length && (productSearch.trim() || productFilter !== 'all') ? 'По заданным условиям товары не найдены.' : 'Товаров пока нет. Добавьте первый.'}</p>}
            </div> : ['services', 'works', 'reviews'].includes(section) ? <div className="content-list">
              {visibleRows.map((row) => {
                const title = recordDisplayTitle(section, row);
                const summary = recordSummary(section, row);
                const hasMedia = Boolean(row.payload?.media?.length || row.payload?.stages?.some((stage) => stage.image));
                return <article className="content-row" key={row.id}>
                  {hasMedia && <ProductThumbnail product={row} />}
                  <div className="content-row__body"><strong>{title}</strong>{summary && <p>{summary}</p>}<div className="content-row__meta"><code>{row.slug}</code><span className={'visibility-status' + (row.published ? ' is-published' : '')}>{row.published ? 'Опубликовано' : 'Черновик'}</span></div></div>
                  <div className="content-row__actions"><button type="button" onClick={() => open(row)}>Изменить</button><button type="button" onClick={() => remove(row)}>Удалить</button></div>
                </article>;
              })}
              {!visibleRows.length && <p className="empty-state">Записей пока нет. Добавьте первую.</p>}
            </div> : <div className="table-wrap table-wrap--content-list">
              <table><thead><tr><th>Название</th><th>Адрес</th><th>Статус</th><th>Действия</th></tr></thead><tbody>
                {visibleRows.map((row) => <tr key={row.id}><td className="table-wrap__content-title" title={row.title}>{row.title}</td><td><code>{row.slug}</code></td><td>{row.published ? 'Опубликовано' : 'Черновик'}</td><td><button type="button" onClick={() => open(row)}>Изменить</button><button type="button" onClick={() => remove(row)}>Удалить</button></td></tr>)}
              </tbody></table>
              {!visibleRows.length && <p className="empty-state">Записей пока нет. Добавьте первую.</p>}
            </div>}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
