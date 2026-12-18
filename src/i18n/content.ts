import type { Lang } from './langs';

/**
 * Translations of the built-in openings (names, descriptions and move comments).
 * Keyed by the original Russian text. Only applied to built-in openings and only
 * while the text is unchanged, so anything the user wrote or renamed is shown as is.
 */
type T = Partial<Record<Exclude<Lang, 'ru'>, string>>;

export const CONTENT: Record<string, T> = {
  // names
  'Итальянская партия': { uz: 'Italyan partiyasi' },
  'Испанская партия': { uz: 'Ispan partiyasi' },
  'Сицилианская защита': { uz: 'Sitsiliya himoyasi' },
  'Ферзевый гамбит': { uz: 'Farzin gambiti' },
  'Лондонская система': { uz: 'London tizimi' },
  'Защита Каро-Канн': { uz: 'Karo-Kann himoyasi' },

  // descriptions
  'Джуоко пиано и защита двух коней: классический план с c3, d3 и неспешным маневрированием.': {
    uz: 'Juoko piano va ikki ot himoyasi: c3, d3 va shoshilmasdan manyovr qilishga asoslangan klassik reja.',
  },
  'Руй Лопес: закрытый вариант, открытый вариант, берлинская защита и защита Классическая.': {
    uz: 'Ruy Lopes: yopiq variant, ochiq variant, Berlin himoyasi va klassik himoya.',
  },
  'Игра за чёрных: Найдорф против открытых систем, а также ответы на Алапина, закрытый вариант и Россолимо-Мосвальд.': {
    uz: 'Qoralar uchun o‘yin: ochiq tizimlarga qarshi Naydorf varianti, shuningdek Alapin, yopiq variant va Moskva variantiga javoblar.',
  },
  'Ответы белых на отказанный и принятый ферзевый гамбит, славянскую защиту, Чигорина и контргамбит Альбина.': {
    uz: 'Oqlarning rad etilgan va qabul qilingan farzin gambiti, Slavyan himoyasi, Chigorin himoyasi va Albin qarshi gambitiga javoblari.',
  },
  'Универсальная схема за белых: d4, Bf4, e3, c3, Nd2, Ngf3, Bd3.': {
    uz: 'Oqlar uchun universal tizim: d4, Bf4, e3, c3, Nd2, Ngf3, Bd3.',
  },
  'Надёжная защита за чёрных: классический вариант, вариант продвижения, разменный и 2. Nc3.': {
    uz: 'Qoralar uchun ishonchli himoya: klassik variant, ilgarilash varianti, almashinuv varianti va 2. Nc3.',
  },

  // move comments
  'Английская атака.': { uz: 'Ingliz hujumi.' },
  'Асимметричная борьба за центр.': { uz: 'Markaz uchun nosimmetrik kurash.' },
  'Атака Маршалла.': { uz: 'Marshall hujumi.' },
  'Атакуем f7.': { uz: 'f7 ga hujum qilamiz.' },
  'Атакующая постановка «камень».': { uz: 'Hujumkor «Stounvoll» tuzilmasi.' },
  'Белые предлагают пешку за центр.': { uz: 'Oqlar markaz evaziga piyoda taklif qiladi.' },
  'Берлинская защита.': { uz: 'Berlin himoyasi.' },
  'Берлинский эндшпиль.': { uz: 'Berlin endshpili.' },
  'Вариант Алапина.': { uz: 'Alapin varianti.' },
  'Вариант Мосвальда.': { uz: 'Moskva varianti.' },
  'Вариант Найдорфа: контроль поля b5 и гибкость.': { uz: 'Naydorf varianti: b5 maydonini nazorat qilish va moslashuvchanlik.' },
  'Вариант продвижения.': { uz: 'Ilgarilash varianti.' },
  'Венгерская защита.': { uz: 'Venger himoyasi.' },
  'Готовим d4 и отступление слону на c2.': { uz: 'd4 ni tayyorlaymiz va filga c2 ga chekinish joyini beramiz.' },
  'Давление на коня c6, защищающего e5.': { uz: 'e5 ni himoya qilayotgan c6 dagi otga bosim.' },
  'Даём слону отступление на a2 и захватываем пространство.': { uz: 'Filga a2 ga chekinish joyini beramiz va maydon egallaymiz.' },
  'Джуоко пианиссимо: спокойное построение с долгой борьбой.': { uz: 'Juoko pianissimo: uzoq kurashga mo‘ljallangan sokin tuzilma.' },
  'Джуоко пиано — «тихая игра».': { uz: 'Juoko piano — «sokin o‘yin».' },
  'Закрытый вариант.': { uz: 'Yopiq variant.' },
  'Защита Морфи.': { uz: 'Morfi himoyasi.' },
  'Защита Чигорина.': { uz: 'Chigorin himoyasi.' },
  'Защита двух коней.': { uz: 'Ikki ot himoyasi.' },
  'Классическая защита.': { uz: 'Klassik himoya.' },
  'Классический вариант: слон выходит до e6.': { uz: 'Klassik variant: fil e6 dan oldin chiqadi.' },
  'Контргамбит Альбина.': { uz: 'Albin qarshi gambiti.' },
  'Не пускаем слона на g4 и готовим d4.': { uz: 'Filni g4 ga qo‘ymaymiz va d4 ni tayyorlaymiz.' },
  'Острее всего — вскрыть центр.': { uz: 'Eng keskini — markazni ochish.' },
  'Отказанный ферзевый гамбит.': { uz: 'Rad etilgan farzin gambiti.' },
  'Открытый вариант.': { uz: 'Ochiq variant.' },
  'Принятый ферзевый гамбит.': { uz: 'Qabul qilingan farzin gambiti.' },
  'Против староиндийской схемы.': { uz: 'Qadimgi hind tuzilmasiga qarshi.' },
  'Разменный вариант.': { uz: 'Almashinuv varianti.' },
  'Система Ласкера.': { uz: 'Lasker tizimi.' },
  'Славянская защита.': { uz: 'Slavyan himoyasi.' },
  'Слон выходит до e3 — основа системы.': { uz: 'Fil e3 dan oldin chiqadi — tizimning asosi.' },
  'Слон нацелен на слабый пункт f7.': { uz: 'Fil zaif f7 nuqtasini nishonga olgan.' },
  'Сохраняем слона от размена.': { uz: 'Filni almashinuvdan saqlaymiz.' },
};
