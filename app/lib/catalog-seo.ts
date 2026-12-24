import type { ProductRecord } from '../components/ProductCard/ProductCard';

export const catalogGroups = [
  { slug: 'shchekovye-drobilki', title: 'Щековые дробилки', description: 'Щековые дробилки для подготовки и переработки материала. Сравните модели по характеристикам и уточните комплектацию.', pattern: /(?:щ[её]ков\S*\s+дробил|дробил\S*\s+щ[её]ков)/i },
  { slug: 'grokhoty', title: 'Грохоты', description: 'Грохоты для сортировки материала по фракциям. Выберите модель и уточните подходящие сита и условия работы.', pattern: /грохот/i },
  { slug: 'kontsentratsionnye-stoly', title: 'Концентрационные столы', description: 'Концентрационные столы для обогащения материала. Сравните исполнения и запросите подбор под вашу задачу.', pattern: /стол\S*\s+концентрац/i },
  { slug: 'lentochnye-konveyery', title: 'Ленточные конвейеры', description: 'Конвейерное оборудование для транспортировки материала. Уточните длину, условия эксплуатации и стоимость.', pattern: /конве[й]?ер/i },
] as const;

export function groupProducts(slug: string, products: ProductRecord[]): ProductRecord[] {
  const group = catalogGroups.find((item) => item.slug === slug);
  if (!group) return [];
  return products.filter((product) => {
    if (!group.pattern.test(product.title) || /^(?:ремонт|производство|запчаст|плит[аы]|брон[ья]|услуг)/i.test(product.title)) return false;
    if (slug === 'lentochnye-konveyery' && /для разделения|барабан/i.test(product.title)) return false;
    if (slug === 'shchekovye-drobilki') {
      // The imported 200×300 entry is labelled 230×320. Keep its existing URL while the model is verified.
      if (product.slug === 'drobilka-shchekovaya-200-na-300-244561230') return false;
      if (/лабораторн|laboratorn|дщ[ -]?60/i.test(product.title + ' ' + product.slug)) return false;
    }
    return true;
  });
}

export function productDisplayName(product: ProductRecord, variant?: { name?: string }) {
  const name = variant?.name?.trim();
  if (!name || name.toLocaleLowerCase('ru') === product.title.toLocaleLowerCase('ru')) return product.title;
  const [model, ...details] = name.split(' — ');
  if (details.length && product.title.toLocaleLowerCase('ru').endsWith(' ' + model.toLocaleLowerCase('ru'))) {
    return product.title + ' — ' + details.join(' — ');
  }
  const titleStart = product.title.trim().split(/\s+/)[0].toLocaleLowerCase('ru');
  const nameStart = name.split(/\s+/)[0].toLocaleLowerCase('ru');
  if (name.toLocaleLowerCase('ru').includes(product.title.toLocaleLowerCase('ru')) || (titleStart.length >= 4 && titleStart === nameStart)) return name;
  return `${product.title} — ${name}`;
}

export function withUnit(value: unknown, unit?: string) {
  const text = value && typeof value === 'object' && 'min' in value && 'max' in value ? `${value.min}–${value.max}` : String(value);
  return unit && /^\s*[+-]?\d+(?:[.,]\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?\s*$/.test(text) ? `${text} ${unit}` : text;
}
