// One-time edits of known legacy entries. Keep editor overrides and retain a rollback copy.
const emptyDescriptions = {
  'grokhot-gil': 'Грохот ГИЛ разделяет сыпучий материал по крупности. Для выбора типоразмера укажите подачу в час, исходную крупность и требуемые фракции.',
  'grokhot-sukhogo-obogashchenie': 'Для подбора грохота сухого обогащения важны влажность и состав сырья. Уточните долю мелких частиц и размеры фракций, которые нужно отделить.',
  'grokhot-vysokochastotnyy': 'Высокочастотный грохот применяют для разделения материала на мелкие фракции. При запросе укажите требуемую границу разделения и условия подачи.',
  'grokhot-inertsionnyy': 'Инерционный грохот сортирует материал на ситах. Число ярусов и размер ячеек подбирают под требуемые фракции и нагрузку на линию.',
  'tsentrobezhnyy-kontsentrator': 'Центробежный концентратор используют для выделения тяжёлой фракции. Чтобы выбрать исполнение, укажите вид сырья, его крупность и объём переработки.',
  'stol-kontsentratsionnyy-sko-05': 'Стол СКО-05 служит для гравитационного обогащения. В запросе укажите, какой материал поступает на деку, его крупность и на какой стадии нужен стол.',
};

const serviceCopy = {
  'remonta-gornogo-oborudovaniya-205683521': 'Для оценки ремонта горного оборудования пришлите марку, заводской номер и описание неисправности. Укажите, где установлено оборудование и какие узлы уже проверяли.',
  'remont-konusnoy-drobilki-205338975': 'Для расчёта ремонта конусной дробилки укажите модель и наработку. Приложите сведения о состоянии брони и узла регулировки, если они есть в акте осмотра.',
  'remont-shchekovoy-drobilki-205338973': 'При запросе ремонта щековой дробилки укажите модель, состояние плит и признаки неисправности. Приложите фото шильдика и имеющуюся дефектную ведомость.',
  'issledovaniye-i-proyektirovaniye-drob-obogatitelnykh-lini-309840948': 'Для проектирования дробильно-обогатительной линии нужны состав сырья, плановая подача и требования к конечному продукту. Укажите, есть ли данные испытаний и образцы материала.',
};

// Match the complete imported text so editorial additions survive the migration.
const legacyService = "Наша компания предлагает услуги по исследованию и проектированию дробильно‑обогатительных линий, а также выполняет ремонт горного оборудования, включая конусные и щековые дробилки. Оплата любым удобным способом. Возможна рассрочка.";
const legacyCopy = {
  'drobilka-laboratornaya-dshch-60kh100m-na-rame-212986692': "Модель: ДЩ 60х100М.\nКонструкция: на раме.\nСтрана-производитель: Россия.\nЭксплуатация: новый.\nВес: 141 кг/шт.\nРазмер загрузочного отверстия: 60х100 мм. Работаем официально. Заключаем договор. Оплата любым удобным способом.",
  'drobilka-shchekovaya-250kh400-do-21-t-ch-313587108': "Эксплуатация: новое оборудование.\nРазмер входного материала: до 220 мм.\nРазмер фракции на входе: ≤210 мм.\nРазмер выходного материала: 25–60 мм. Работаем официально. Заключаем договор. Оплата любым удобным способом.",
  'otsadochnaya-mashina-mod-dlya-zolota-318307794': "Приёмное отверстие: ширина — 110 мм, длина — 160 мм;\nКрупность исходного питания: не более 5 мм;\nЧастота хода конусов: 320 об/мин. Работаем официально, заключаем договор, в котором прописываем все условия: оплата, сроки поставки, отгрузки.",
  'shchekovaya-drobilka-smd-116-213637732': "Модель: СМД-116.\nСтрана-производитель: Россия.\nЭксплуатация: новая.\nНапряжение: 380 В.\nЧисло оборотов шкива дробилки: 275 об/мин. Работаем официально. Заключаем договор. Оплата любым удобным способом. Возможна рассрочка.",
  'stol-kontsentratsionny-sko-1-212986687': "Производитель\nМодель: СКО-1.\nОбщий вес: 250 кг.\nРазмеры (длина, ширина, высота) : 2,5х0,9х1,15 м.\nПроизводительность: до 0,4 т/ч.\nКрупность питания: в пределах 0,2–2,0 мм. Работаем официально. Заключаем договор. Оплата любым удобным способом.",
};

function revise(slug, data) {
  const facts = data.characteristics || {};
  const old = data.description || '';
  if (!old.trim() && Object.hasOwn(emptyDescriptions, slug)) data.description = emptyDescriptions[slug];
  if (old === legacyService && Object.hasOwn(serviceCopy, slug)) data.description = serviceCopy[slug];
  if (slug === 'drobilka-shchekovaya-250kh400-do-21-t-ch-313587108' &&
      facts['Размер входного материала'] === 'до 220 мм' && facts['Размер фракции на входе'] === '≤210 мм') {
    delete facts['Размер входного материала'];
    delete facts['Размер фракции на входе'];
    if (old === legacyCopy[slug]) {
      data.description = 'Щековая дробилка с приёмным отверстием 250×400 мм. Для расчёта укажите породу, размер самых крупных кусков и требуемую фракцию на выходе. Допустимую крупность сырья уточним для вашего материала.';
    }
  }
  if (slug === 'drobilka-shchekovaya-shchds-150x250' && facts['Крупность исходного материала, не более'] === '140x240') {
    facts['Крупность исходного материала, не более'] = '140 × 240 мм';
    // The catalog's numeric field is in m³/h. Keep the passport's mass flow separate.
    if (facts['Производительность'] === 3) {
      delete facts['Производительность'];
      facts['Производительность по паспорту'] = '1–3 т/ч';
    }
    data.seoTitle ||= 'Щековая дробилка ЩДС 150×250 — характеристики и цена';
    data.seoDescription ||= 'ЩДС 150×250 для дробления горных пород. Размер приёмного отверстия, мощность и масса. Запросите расчёт под ваше сырьё и условия поставки.';
  }
  if (slug === 'drobilka-shchekovaya-promyshlennaya-garantiyey-318307802' && /100×150 мм/.test(old)) {
    for (const [name, value] of Object.entries(facts)) {
      if (/^при[её]мное отверстие/i.test(name) && value === '100×150 мм') delete facts[name];
    }
    data.description = old.replace(/^При[её]мное отверстие[^\n]*100×150 мм\.?\s*/i, '');
  }
  if (slug === 'drobilka-laboratornaya-dshch-60kh100m-na-rame-212986692' && old === legacyCopy[slug]) {
    data.description = 'Лабораторная щековая дробилка ДЩ 60×100М на раме для подготовки проб. Для подбора укажите массу одной пробы, исходную крупность и требования к материалу после дробления.';
  }
  if (slug === 'shchekovaya-drobilka-smd-116-213637732' && old === legacyCopy[slug]) {
    data.description = 'Щековая дробилка СМД-116 для дробления горных пород. При подборе для действующей линии укажите крупность питания, требуемый выход и ограничения по месту установки. Состав поставки согласуем при расчёте.';
  }
  if (slug === 'otsadochnaya-mashina-mod-dlya-zolota-318307794' && facts['Приёмное отверстие'] === 'ширина — 110 мм, длина — 160 мм') {
    for (const fields of [facts, ...(data.variants || []).map(item => item.characteristics || {})]) {
      if (fields['Приёмное отверстие'] === 'ширина — 110 мм, длина — 160 мм') delete fields['Приёмное отверстие'];
      if (fields['Крупность исходного питания'] === 'не более 5 мм') delete fields['Крупность исходного питания'];
      if (fields['Частота хода конусов'] === '320 об/мин.') delete fields['Частота хода конусов'];
    }
    if (old === legacyCopy[slug]) data.description = 'Выберите исполнение отсадочной машины МОД. При запросе расчёта укажите крупность сырья и требуемую производительность.';
  }
  if (slug === 'stol-kontsentratsionny-sko-1-212986687' && facts['Размеры (длина, ширина, высота)'] === '2,5х0,9х1,15 м') {
    const first = data.variants?.find(item => item.slug === 'variant-1');
    if (first) {
      first.characteristics = { ...facts, ...first.characteristics };
      data.characteristics = { 'Модель': 'СКО-1' };
      if (old === legacyCopy[slug]) data.description = 'Исполнения СКО-1 различаются размерами и назначением. Выберите вариант, чтобы посмотреть его параметры и стоимость.';
    }
  }
}

export function applyCatalogCorrections(db, now) {
  db.exec('CREATE TABLE IF NOT EXISTS seo_catalog_originals (id INTEGER PRIMARY KEY, title TEXT, payload_json TEXT, updated_at TEXT)');
  const backup = db.prepare('INSERT OR IGNORE INTO seo_catalog_originals SELECT id,title,payload_json,updated_at FROM admin_content WHERE id=?');
  const save = db.prepare('UPDATE admin_content SET title=?,payload_json=?,updated_at=? WHERE id=?');
  for (const row of db.prepare("SELECT id,slug,type,title,payload_json FROM admin_content WHERE type IN ('products','categories','services','works')").all()) {
    const data = JSON.parse(row.payload_json);
    const before = JSON.stringify(data);
    let title = row.title.replaceAll('Конвеер', 'Конвейер').replaceAll('конвеер', 'конвейер');
    if (row.type === 'services' || row.type === 'works') {
      // Links indicate related equipment only. A link does not assert what was supplied.
      const jaw = 'drobilka-shchekovaya-shchds-150x250';
      const screen = 'grokhot-gis-22-213408430';
      const conveyor = 'konveyer-213639907';
      const table = 'stol-sko-2-212982975';
      const laboratory = 'drobilka-laboratornaya-dshch-60kh100m-na-rame-212986692';
      if (data.productSlugs === undefined) {
        if (row.type === 'works' && /строительных отходов|бетонного производства/i.test(title)) data.productSlugs = [jaw, screen, conveyor];
        else if (row.type === 'works' && /обогащению|обогащения/i.test(title)) data.productSlugs = [table, screen];
        else if (row.type === 'services' && /исследование материала/i.test(title)) data.productSlugs = [laboratory, table];
        else if (row.type === 'services' && /продажа|монтаж|проектирование линий/i.test(title)) data.productSlugs = [jaw, screen, conveyor];
      }
    }
    if (row.type === 'products') {
      revise(row.slug, data);
      if (row.slug === 'stol-kontsentratsionny-sko-1-212986687' && title === 'Стол концентрационный СКО-1 2,5х0,9х1,15 м' && data.variants?.length > 1) title = 'Стол концентрационный СКО-1';
      if (row.slug === 'gidromonitor-dlya-rossypnykh-mestorozhdeni-253449637' && title === 'Гидромонитор для россыпных месторождений' && data.characteristics?.['Рабочее давление воды']?.includes?.('1,5 МПа')) title += ' до 1,5 МПа';
    }
    const after = JSON.stringify(data);
    if (before === after && title === row.title) continue;
    backup.run(row.id);
    save.run(title, after, now, row.id);
  }
}
