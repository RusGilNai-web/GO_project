/** Правила из макета: 3–24 символа, пробелы по краям не считаются, служебные символы недопустимы. */
export function checkNickname(value: string) {
  const name = value.trim()
  if (name.length < 3 || name.length > 24) return 'Введите от 3 до 24 символов'
  if (!/^[\p{L}\p{N} _-]+$/u.test(name)) return 'Служебные символы недопустимы'
  return null
}
