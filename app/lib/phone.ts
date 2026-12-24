export function phoneHref(value: string) {
  const phone = value.replace(/[^\d+]/g, '');
  return 'tel:' + phone.replace(/^[78](\d{10})$/, '+7$1');
}
