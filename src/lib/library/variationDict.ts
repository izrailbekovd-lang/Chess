/**
 * Dictionary for variation names (see variationNames.ts). Lines are
 *   H English | ru noun | gender | uz | uz after a name (possessive)   — head word (Variation, Defense…)
 *   A English | ru adjective (masculine) | uz [| n]                     — adjective; "n" = noun in Uzbek
 *   N English | ru nominative [| ru genitive]                           — surname (Uzbek keeps the original)
 *   O English | ru noun | gender | uz [| ru genitive]                   — common noun (Dragon, Hedgehog…)
 *   S English | ru (masculine adjective or fixed text) | uz [| fixed]   — status after the head (Accepted…)
 *   P English segment | ru | uz                                         — whole segment
 * Russian surnames use the established spelling where it exists (Найдорф, Стейниц, Нимцович).
 */

export type Word =
  | { k: 'head'; ru: string; g: 'm' | 'f' | 'n'; uz: string; uzPoss: string }
  | { k: 'adj'; ru: string; uz: string; uzNoun?: boolean; forms?: Record<'m' | 'f' | 'n', string> }
  | { k: 'name'; ru: string; gen?: string; uz?: string }
  | { k: 'noun'; ru: string; g: 'm' | 'f' | 'n'; uz: string; gen?: string }
  | { k: 'status'; ru: string; uz: string; fixed?: boolean };

const HEADS = `
H Variation | вариант | m | variant | varianti
H Variations | варианты | m | variantlar | variantlari
H Defense | защита | f | himoya | himoyasi
H Attack | атака | f | hujum | hujumi
H Gambit | гамбит | m | gambit | gambiti
H Countergambit | контргамбит | m | qarshi gambit | qarshi gambiti
H Counterattack | контратака | f | qarshi hujum | qarshi hujumi
H System | система | f | tizim | tizimi
H Line | линия | f | liniya | liniyasi
H Opening | дебют | m | debyut | debyuti
H Formation | построение | n | tuzilma | tuzilmasi
H Trap | ловушка | f | tuzoq | tuzog‘i
H Game | партия | f | partiya | partiyasi
H Sacrifice | жертва | f | qurbonlik | qurbonligi
H Setup | расстановка | f | joylashuv | joylashuvi
H Plan | план | m | reja | rejasi
H Extension | продолжение | n | davom | davomi
H Bind | построение | n | tuzilma | tuzilmasi
`;

const STATUS = `
S Accepted | принятый | qabul qilingan
S Declined | отказанный | rad etilgan
S Deferred | отложенный | kechiktirilgan
S Reversed | в обращении | teskari ranglar bilan | fixed
`;

const ADJ = `
A Classical | классический | klassik
A Compromised | компрометированный | buzilgan
A Venezolana | венесуэльский | Venesuela | n
A Arctic | арктический | arktik
A Abbazia | аббацийский | Abbatsiya | n
A Basque | баскский | bask | n
A Birmingham | бирмингемский | Birmingem | n
A Düsseldorf | дюссельдорфский | Dyusseldorf | n
A Blockade | блокадный | blokada | n
A Semi-Classical | полуклассический | yarim klassik
A Neo-Classical | неоклассический | neoklassik
A Exchange | разменный | almashinuv | n
A Modern | современный | zamonaviy
A Neo-Modern | неосовременный | neozamonaviy
A Closed | закрытый | yopiq
A Open | открытый | ochiq
A Fianchetto | фианкеттный | fianketto | n
A Main | главный | asosiy
A Normal | обычный | odatiy
A Standard | стандартный | standart
A Orthodox | ортодоксальный | ortodoksal
A Neo-Orthodox | неоортодоксальный | neoortodoksal
A Symmetrical | симметричный | simmetrik
A Symmetric | симметричный | simmetrik
A Ultra-Symmetrical | ультрасимметричный | o‘ta simmetrik
A Advance | продвинутый | ilgarilash | n
A Accelerated | ускоренный | tezlashtirilgan
A Hyperaccelerated | сверхускоренный | o‘ta tezlashtirilgan
A Double | двойной | ikki tomonlama
A Wing | фланговый | qanot | n
A Flank | фланговый | qanot | n
A Quiet | спокойный | sokin
A Traditional | традиционный | an’anaviy
A Positional | позиционный | pozitsion
A Central | центральный | markaziy
A Center | центральный | markaziy
A Old | старый | eski
A New | новый | yangi
A Early | ранний | erta
A Delayed | запоздалый | kechiktirilgan
A Ultra-Delayed | сверхзапоздалый | o‘ta kechiktirilgan
A Immediate | немедленный | darhol
A Improved | улучшенный | yaxshilangan
A Flexible | гибкий | moslashuvchan
A Dynamic | динамичный | dinamik
A Sharp | острый | o‘tkir
A Slow | медленный | sekin
A Full | полный | to‘liq
A Small | малый | kichik
A Great | большой | katta
A Grand | большой | katta
A Short | короткий | qisqa
A Long | длинный | uzun
A Rare | редкий | kamyob
A Primitive | примитивный | oddiy
A Original | оригинальный | asl
A Forgotten | забытый | unutilgan
A Wild | дикий | yovvoyi
A Mad | бешеный | telba
A Fluid | гибкий | moslashuvchan
A Forcing | форсированный | majburiy
A Defensive | защитный | himoyaviy
A Transpositional | транспозиционный | o‘rin almashinuvli
A Kingside | королевский | qirol qanoti | n
A Queenside | ферзевый | farzin qanoti | n
A Black | чёрный | qora
A Hybrid | гибридный | gibrid
A Inverted | обращённый | teskari
A Pseudo | псевдо | soxta
A Endgame | эндшпильный | endshpil | n
A Positional | позиционный | pozitsion
A Retreat | отступательный | chekinish | n
A Correspondence | заочный | sirtqi
A Poisoned | отравленный | zaharlangan
A Eastern | восточный | sharqiy
A Western | западный | g‘arbiy
A Anti | анти | anti
A Sicilian | сицилианский | Sitsiliya | n
A French | французский | fransuz | n
A English | английский | ingliz | n
A Spanish | испанский | ispan | n
A Italian | итальянский | italyan | n
A Scandinavian | скандинавский | Skandinaviya | n
A Russian | русский | rus | n
A Austrian | австрийский | Avstriya | n
A Hungarian | венгерский | Vengriya | n
A Polish | польский | Polsha | n
A Czech | чешский | Chexiya | n
A Swiss | швейцарский | Shveysariya | n
A German | немецкий | nemis | n
A Norwegian | норвежский | Norvegiya | n
A Swedish | шведский | Shvetsiya | n
A Danish | датский | Daniya | n
A Bulgarian | болгарский | Bolgariya | n
A Ukrainian | украинский | Ukraina | n
A Romanian | румынский | Ruminiya | n
A Argentine | аргентинский | Argentina | n
A Argentinian | аргентинский | Argentina | n
A American | американский | Amerika | n
A Chinese | китайский | Xitoy | n
A Mexican | мексиканский | Meksika | n
A Siberian | сибирский | Sibir | n
A Icelandic | исландский | Islandiya | n
A Finnish | финский | Finlyandiya | n
A Armenian | армянский | Armaniston | n
A Bavarian | баварский | Bavariya | n
A Lithuanian | литовский | Litva | n
A Dutch | голландский | golland | n
A Catalan | каталонский | katalon | n
A Slav | славянский | slavyan | n
A Indian | индийский | hind | n
A Baltic | балтийский | boltiq | n
A Mediterranean | средиземноморский | o‘rta yer dengizi | n
A Scotch | шотландский | shotland | n
A Irish | ирландский | Irlandiya | n
A Swiss | швейцарский | Shveysariya | n
A Anglo-Slav | англо-славянский | ingliz-slavyan | n
A Anglo-Indian | англо-индийский | ingliz-hind | n
A Anglo-Dutch | англо-голландский | ingliz-golland | n
A Anglo-Scandinavian | англо-скандинавский | ingliz-skandinaviya | n
A Anglo-Grünfeld | англо-грюнфельдовский | ingliz-gryunfeld | n
A Anglo-Lithuanian | англо-литовский | ingliz-litva | n
A Neo-Catalan | неокаталонский | neokatalon | n
A Pseudo-Catalan | псевдокаталонский | soxta katalon | n
A Neo-Grünfeld | неогрюнфельдовский | neogryunfeld | n
A Franco-Sicilian | франко-сицилианский | fransuz-sitsiliya | n
A Nimzo-English | нимцо-английский | nimso-ingliz | n
A Nimzo-Dutch | нимцо-голландский | nimso-golland | n
A Czech-Indian | чешско-индийский | chex-hind | n
A Slav-Indian | славянско-индийский | slavyan-hind | n
A Berlin | берлинский | Berlin | n
A Moscow | московский | Moskva | n
A Leningrad | ленинградский | Leningrad | n
A Yugoslav | югославский | Yugoslaviya | n
A Vienna | венский | Vena | n
A Viennese | венский | Vena | n
A Budapest | будапештский | Budapesht | n
A Paris | парижский | Parij | n
A Venice | венецианский | Venetsiya | n
A Brooklyn | бруклинский | Bruklin | n
A Carlsbad | карлсбадский | Karlsbad | n
A St. Petersburg | петербургский | Peterburg | n
A Zurich | цюрихский | Syurix | n
A London | лондонский | London | n
A Prague | пражский | Praga | n
A Warsaw | варшавский | Varshava | n
A Stockholm | стокгольмский | Stokgolm | n
A Hastings | гастингсский | Xastings | n
A Belgrade | белградский | Belgrad | n
A Riga | рижский | Riga | n
A Novosibirsk | новосибирский | Novosibirsk | n
A Chelyabinsk | челябинский | Chelyabinsk | n
A Tashkent | ташкентский | Toshkent | n
A Yerevan | ереванский | Yerevan | n
A Copenhagen | копенгагенский | Kopengagen | n
A Frankfurt | франкфуртский | Frankfurt | n
A Amsterdam | амстердамский | Amsterdam | n
A Manhattan | манхэттенский | Manxetten | n
A Chicago | чикагский | Chikago | n
A Wiesbaden | висбаденский | Visbaden | n
A Mannheim | мангеймский | Mangeym | n
A Goteborg | гётеборгский | Gyoteborg | n
A Dresden | дрезденский | Drezden | n
A Edinburgh | эдинбургский | Edinburg | n
A Bled | бледский | Bled | n
A Zagreb | загребский | Zagreb | n
A Scheveningen | схевенингенский | Sxeveningen | n
A Meran | меранский | Meran | n
A Semi-Meran | полумеранский | yarim meran | n
A Barmen | барменский | Barmen | n
A Breslau | бреславльский | Breslau | n
A Debrecen | дебреценский | Debretsen | n
A Linares | линаресский | Linares | n
A Seville | севильский | Sevilya | n
A Kiel | кильский | Kil | n
A Graz | грацский | Grats | n
A Oxford | оксфордский | Oksford | n
A Cambridge | кембриджский | Kembrij | n
A Sicilian | сицилианский | Sitsiliya | n
A Valencian | валенсийский | Valensiya | n
A Portuguese | португальский | Portugaliya | n
A Australian | австралийский | Avstraliya | n
A Westphalian | вестфальский | Vestfaliya | n
A Netherlands | нидерландский | Niderlandiya | n
A Kazakh | казахский | qozoq | n
A Haiti | гаитянский | Gaiti | n
`;

const NOUNS = `
O Dragon | дракон | m | ajdar
O Hedgehog | ёж | m | tipratikan | ежа
O Lion | лев | m | sher | льва
O Rat | крыса | f | kalamush
O Pterodactyl | птеродактиль | m | pterodaktil | птеродактиля
O Hippopotamus | гиппопотам | m | begemot
O Stonewall | каменная стена | f | tosh devor | каменной стены
O Benoni | Бенони | n | Benoni | Бенони
O Grünfeld | Грюнфельд | m | Gryunfeld | Грюнфельда
O Hippo | гиппопотам | m | begemot
O Snake | змея | f | ilon
O Crocodile | крокодил | m | timsoh
O Monkey | обезьяна | f | maymun
O Mosquito | комар | m | chivin
O Hawk | ястреб | m | qirg‘iy
O Scorpion | скорпион | m | chayon
O Lizard | ящерица | f | kaltakesak
O Unicorn | единорог | m | yakkashox
O Penguin | пингвин | m | pingvin
O Walrus | морж | m | mors | моржа
O Giraffe | жираф | m | jirafa
O Squirrel | белка | f | olmaxon
O Woodchuck | сурок | m | sug‘ur | сурка
O Kingfisher | зимородок | m | baliqchi qush | зимородка
O Lobster | омар | m | omar
O Cobra | кобра | f | kobra
O Mongoose | мангуст | m | mangust
O Cormorant | баклан | m | qorabuzov
O Snail | улитка | f | shilliqqurt
O Tortoise | черепаха | f | toshbaqa
O Whale | кит | m | kit
O Wasp | оса | f | ari
O Crab | краб | m | qisqichbaqa
O Duck | утка | f | o‘rdak
O Porcupine | дикобраз | m | jayra
O Wolf | волк | m | bo‘ri
O Falcon | сокол | m | lochin
O Vulture | гриф | m | tasqara
O Goblin | гоблин | m | goblin
O Unicorn | единорог | m | yakkashox
O Spike | шип | m | tikan
O Pin | связка | f | bog‘lash
O Storm | штурм | m | hujum
O Pawn | пешка | f | piyoda
O Knight | конь | m | ot | коня
O Bishop | слон | m | fil
O Queen | ферзь | m | farzin | ферзя
O King | король | m | qirol | короля
O Castling | рокировка | f | rokirovka
`;

const NAMES = `
N Winawer | Винавер
N Grob | Гроб
N l'Hermet | Лермет
N Zilbermints-Benoni | Зильберминц — Бенони | Зильберминца — Бенони
N Bird | Берд
N Prins | Принс
N Norwalde | Норвальде
N Pseudo-Tarrasch | псевдо-Тарраш
N Romford | Ромфорд
N Ross | Росс
N Norfolk | Норфолк
N Rasa | Раса
N Lanc | Ланц
N Arnold | Арнольд
N Frankenstein | Франкенштейн
N Dracula | Дракула
N Ghulam | Гулам
N Kassim | Кассим
N Busch | Буш
N Gass | Гасс
N Ekstrom | Экстрём
N Weinsbach | Вайнсбах
N Soller | Соллер
N Gent | Гент
N Alessi | Алесси
N Asten | Астен
N Burk | Бурк
N Winterberg | Винтерберг
N Steinbok | Стейнбок
N Wolferts | Вольфертс
N Damhaug | Дамхауг
N Dougherty | Догерти
N Gladbacher | Гладбахер
N Hulsemann | Хюльсеман
N Jendrossek | Ендроссек
N Kluever | Клювер
N Liebig | Либих
N Melleby | Меллебю
N Karniewski | Карневский
N Billockus | Биллокус
N Johansen | Йохансен
N Dunst | Дунст
N Perrenet | Перрене
N Kuijk | Кёйк
N Richter-Grob | Рихтер — Гроб | Рихтера — Гроба
N Steinitz | Стейниц
N Rubinstein | Рубинштейн
N Chigorin | Чигорин
N Evans | Эванс
N Morphy | Морфи
N Tarrasch | Тарраш
N Semi-Tarrasch | полу-Тарраш
N Alekhine | Алехин
N Sämisch | Земиш
N Pseudo-Sämisch | псевдо-Земиш
N Nimzowitsch | Нимцович
N Najdorf | Найдорф
N Bogoljubow | Боголюбов
N Alapin | Алапин
N Smith-Morra | Смит-Морра | Смит-Морра
N Botvinnik | Ботвинник
N Paulsen | Паульсен
N Marshall | Маршалл
N Kieseritzky | Кизерицкий
N Panov | Панов
N Keres | Керес
N Tartakower | Тартаковер
N Maróczy | Мароци
N Agincourt | Азенкур
N O'Kelly | О’Келли
N Falkbeer | Фалькбеер
N Lasker | Ласкер
N Torre | Торре
N Anderssen | Андерсен
N McDonnell | Макдоннелл
N Taimanov | Тайманов
N Zilbermints | Зильберминц
N Smyslov | Смыслов
N Spielmann | Шпильман
N Averbakh | Авербах
N Semi-Averbakh | полу-Авербах
N Kan | Кан
N Greco | Греко
N Spassky | Спасский
N Capablanca | Капабланка
N Albin | Альбин
N Breyer | Брейер
N McCutcheon | Маккатчен
N Colle | Колле
N Steiner | Штейнер
N Bronstein | Бронштейн
N Lange | Ланге
N Max | Макс
N Myers | Майерс
N Schlechter | Шлехтер
N Jaenisch | Яниш
N Karpov | Карпов
N Philidor | Филидор
N Bernstein | Бернштейн
N Charousek | Харузек
N Muzio | Муцио
N Reshevsky | Решевский
N Kasparov | Каспаров
N Petrosian | Петросян
N Euwe | Эйве
N Janowski | Яновский
N Staunton | Стаунтон
N Krause | Краузе
N Sozin | Созин
N Stoltz | Штольц
N Schliemann | Шлиман
N Czerniak | Черняк
N Kennedy | Кеннеди
N Pelikan | Пеликан
N Harrwitz | Гарвиц
N Gligoric | Глигорич
N Romanishin | Романишин
N Korchnoi | Корчной
N Blackburne | Блэкберн
N Stanley | Стэнли
N Hanham | Ханэм
N Cozio | Коцио
N Zukertort | Цукерторт
N Réti | Рети
N Richter | Рихтер
N Rauzer | Раузер
N Leonhardt | Леонхардт
N Mieses | Мизес
N Larsen | Ларсен
N Flohr | Флор
N Milner-Barry | Милнер-Бэрри | Милнер-Бэрри
N Rossolimo | Россолимо
N Nyezhmetdinov | Нежметдинов
N Lopez | Лопес
N Salvio | Сальвио
N Allgaier | Альгайер
N Polerio | Полерио
N Noa | Ноа
N Ragozin | Рагозин
N Pachman | Пахман
N Wade | Уэйд
N Lemberger | Лембергер
N Zaitsev | Зайцев
N Tal | Таль
N Sveshnikov | Свешников
N Gunderam | Гундерам
N Mayet | Майет
N Damiano | Дамиано
N Göring | Гёринг
N Sokolsky | Сокольский
N From | Фром
N Krejcik | Крейчик
N Gurgenidze | Гургенидзе
N Opocensky | Опоченский
N Horwitz | Горвиц
N Henneberger | Хеннебергер
N Alekhine-Chatard | Алехин — Шатар | Алехина — Шатара
N Teichmann | Тейхман
N Berger | Бергер
N Panteldakis | Пантелдакис
N Rosentreter | Розентретер
N Gunsberg | Гунсберг
N Pillsbury | Пильсбери
N Brinckmann | Бринкман
N Panno | Панно
N Basman | Басман
N Fritz | Фриц
N Gurevich | Гуревич
N Geller | Геллер
N Mikenas | Микенас
N Carls | Карлс
N Ilyin-Zhenevsky | Ильин-Женевский | Ильина-Женевского
N Lutikov | Лутиков
N Simagin | Симагин
N Boleslavsky | Болеславский
N Levenfish | Левенфиш
N Fischer | Фишер
N Yates | Йейтс
N Urusov | Урусов
N Cunningham | Каннингем
N Schallopp | Шаллоп
N Lolli | Лолли
N Brentano | Брентано
N Cochrane | Кохрейн
N Traxler | Тракслер
N Noteboom | Нотебоом
N Gedult | Гедульт
N Bücker | Бюккер
N Kádas | Кадаш
N Hector | Гектор
N Hergert | Хергерт
N Pirc | Пирц
N Veresov | Вересов
N Barry | Бэрри
N Hunt | Хант
N Kmoch | Кмох
N Trifunovic | Трифунович
N Vitolins | Витолиньш
N Byrne | Бирн
N Dubois | Дюбуа | Дюбуа
N Polugaevsky | Полугаевский
N Bastrikov | Бастриков
N Svenonius | Свенониус
N Stahlberg | Штальберг
N Alatortsev | Алаторцев
N Canal | Каналь
N MacLeod | Маклауд
N Sörensen | Сёренсен
N Sørensen | Сёренсен
N Lewis | Льюис
N Bardeleben | Барделебен
N Miles | Майлс
N Fraser | Фрейзер
N Rosenthal | Розенталь
N Stafford | Стаффорд
N Tayler | Тейлер
N Cordel | Кордель
N Showalter | Шоуолтер
N Worrall | Уоррелл
N Keene | Кин
N Napoleon | Наполеон
N Williams | Уильямс
N Lisitsyn | Лисицын
N Blumenfeld | Блюменфельд
N Borg | Борг
N Rossolimo | Россолимо
N Kotov | Котов
N Schmid | Шмид
N Fajarowicz | Фаярович
N Senechaud | Сенешо
N Balogh | Балог
N Chekhover | Чеховер
N Kholmov | Холмов
N Stein | Штейн
N Labahn | Лабан
N Abrahams | Абрахамс
N Kupreichik | Купрейчик
N Guimard | Гимар
N Haberditz | Хабердиц
N Morozevich | Морозевич
N Duras | Дурас
N Semi-Duras | полу-Дурас
N Burn | Бёрн
N Pollock | Поллок
N Ponziani | Понциани
N Hamppe | Хампе
N Pierce | Пирс
N Kaufmann | Кауфман
N Boden | Боден
N Caro | Каро
N Mason | Мейсон
N Glek | Глек
N Harding | Хардинг
N Ulvestad | Ульвестад
N Romanovsky | Романовский
N Rabinovich | Рабинович
N Howell | Хауэлл
N Levitsky | Левицкий
N Chebanenko | Чебаненко
N Makogonov | Макогонов
N Riumin | Рюмин
N Benko | Бенко
N Bugayev | Бугаев
N Schuehler | Шюлер
N Laroche | Ларош
N Pfeiffer | Пфайфер
N Ware | Уэр
N Hobbs | Хоббс
N Shabalov | Шабалов
N Tennison | Теннисон
N Adorjan | Адорьян
N Kurajica | Кураица
N Bellon | Бельон
N Hartlaub | Хартлауб
N Diemer | Димер
N Blackmar | Блэкмар
N Lazard | Лазар
N Wagner | Вагнер
N Duz-Khotimirsky | Дуз-Хотимирский | Дуз-Хотимирского
N Hromádka | Громадка
N Burille | Бюрий
N Sosonko | Сосонко
N Uhlmann | Ульман
N Barcza | Барца
N Tate | Тейт
N Erben | Эрбен
N Smith | Смит
N Gipslis | Гипслис
N Schiller | Шиллер
N Pytel | Пытель
N Welling | Веллинг
N Alburt | Альбурт
N Mongredien | Монгредьен
N Suttles | Саттлс
N Ljubojevic | Любоевич
N Unzicker | Унцикер
N Weiss | Вейс
N Landau | Ландау
N Hennig | Хенниг
N Ivanchuk | Иванчук
N Seirawan | Сейраван
N Kronberger | Кронбергер
N Mengarini | Менгарини
N Santasiere | Сантасьер
N Carlsen | Карлсен
N Westerinen | Вестеринен
N Kramnik | Крамник
N Jaffe | Джаффе
N Palatnik | Палатник
N Grigoriev | Григорьев
N Sherbakov | Щербаков
N Lipnitsky | Липницкий
N Browne | Браун
N Leong | Леонг
N Duhm | Дум
N Chistyakov | Чистяков
N Süchting | Зюхтинг
N Paoli | Паоли
N Lasa | Ласа
N Halasz | Халас
N Calabrese | Калабрезе
N Bledow | Бледов
N Gianutio | Джанутио
N Hein | Хейн
N Schurig | Шуриг
N Bertin | Бертен
N Sarratt | Сарратт
N Riviere | Ривьер
N Neumann | Нейман
N Rice | Райс
N Rellstab | Рельштаб
N Keidansky | Кейданский
N Murrey | Мюррей
N Schmidt | Шмидт
N Potter | Поттер
N Dubov | Дубов
N Kloss | Клосс
N Knorre | Кнорре
N Mortimer | Мортимер
N Wormald | Уормолд
N Dilworth | Дилворт
N Motzko | Моцко
N Zeller | Целлер
N Popiel | Попель
N Morris | Моррис
N Chandler | Чандлер
N Furman | Фурман
N Belyavsky | Белявский
N Szabo | Сабо
N Lundin | Лундин
N Hübner | Хюбнер
N Donner | Доннер
N Lee | Ли
N Hurst | Херст
N Schneider | Шнейдер
N Grigorian | Григорян
N Schiffler | Шиффлер
N Durkin | Дуркин
N Vaganian | Ваганян
N Parma | Парма
N Mecking | Мекинг
N Perrin | Перрен
N Krebs | Кребс
N Kudischewitsch | Кудишевич
N Pirc-Diemer | Пирц — Димер | Пирца — Димера
N Tamarkin | Тамаркин
N Paleface | Бледнолицый | Бледнолицего
N Grinberg | Гринберг
N Dlugy | Длуги
N Hort | Горт
N Antoshin | Антошин
N Matulovic | Матулович
N Huisl | Хуйсль
N Hornung | Хорнунг
N Riemann | Риман
N Roscher | Рошер
N Collijn | Коллейн
N Kloosterboer | Клостербур
N Kotrč | Котрч
N Jadoul | Жаду
N Ilundain | Илундайн
N Buckley | Бакли
N Matsukevich | Мацкевич
N Geschev | Гешев
N Masur | Мазур
N Westermann | Вестерман
N Dinic | Динич
N Goldman | Гольдман
N Schaeffer | Шеффер
N Dreyev | Дреев
N Herzog | Герцог
N Bulla | Булла
N Campomanes | Кампоманес
N Forgacs | Форгач
N Lobron | Лоброн
N Bowdler | Боудлер
N Nemeth | Немет
N Dunne | Данн
N Marienbad | Мариенбад
N Halasz | Халас
N Andreaschek | Андреашек
N Finegold | Файнголд
N Heidenfeld | Хайденфельд
N Schofman | Шофман
N Acton | Актон
N Katalimov | Каталымов
N Quinteros | Кинтерос
N Aronin | Аронин
N Robatsch | Робач
N Cortlever | Кортлевер
N Zagorovsky | Загоровский
N Kharlov | Харлов
N Gufeld | Гуфельд
N Totsky | Тоцкий
N Kalashnikov | Калашников
N Löwenthal | Лёвенталь
N Peresypkin | Пересыпкин
N Drazic | Дражич
N Kveinis | Квейнис
N Koch | Кох
N Spraggett | Спраггетт
N Szén | Сен
N Ponomariov | Пономарёв
N Kopec | Копец
N Dorfman | Дорфман
N Ginsberg | Гинсберг
N Kantscher | Канчер
N Ivanov | Иванов
N Zollner | Цолльнер
N Bernard | Бернар
N Belezky | Белецкий
N Topalov | Топалов
N Soltis | Солтис
N Matanovic | Матанович
N Velimirovic | Велимирович
N Adams | Адамс
N Dekker | Деккер
N Perenyi | Перени
N Ivkov | Ивков
N Pinova | Пинова
N Carlson | Карлсон
N Hoffmann | Гофман
N Reuter | Ройтер
N Pelikan | Пеликан
N Frenkel | Френкель
N Lputian | Лпутян
N Eliskases | Элисказес
N Shaposhnikov | Шапошников
N Ellis | Эллис
N Maric | Марич
N Shirov | Широв
N Anand | Ананд
N Gledhill | Гледхилл
N Olland | Олланд
N Kunin | Кунин
N Kondratiyev | Кондратьев
N Eingorn | Эйнгорн
N Portisch | Портиш
N Hook | Хук
N Beyer | Байер
N Radisch | Радиш
N Leonardis | Леонардис
N Weber | Вебер
N Speers | Спирс
N Schippler | Шипплер
N Hall | Холл
N Walker | Уокер
N Pratt | Пратт
N Kitchener | Китченер
N Fyfe | Файф
N Mariotti | Мариотти
N Meitner | Мейтнер
N Zhuravlev | Журавлёв
N Heyde | Хейде
N Rotlewi | Ротлеви
N Soldatenkov | Солдатенков
N Schubert | Шуберт
N Shirazi | Ширази
N Hinrichsen | Хинрихсен
N Pickler | Пиклер
N Boren | Борен
N Bryan | Брайан
N Grimm | Гримм
N Carrera | Каррера
N Eisenberg | Айзенберг
N Orsini | Орсини
N Stamma | Стамма
N Villemson | Виллемсон
N Becker | Беккер
N Schulder | Шульдер
N Wagenbach | Вагенбах
N McCormick | Маккормик
N Blachly | Блэкли
N Baldwin | Болдуин
N Bello | Белло
N Middleton | Миддлтон
N Holloway | Холлоуэй
N Kling | Клинг
N Quaade | Кваде
N Testa | Теста
N Hanstein | Ганштейн
N Schultz | Шульц
N Cook | Кук
N Cotter | Коттер
N Kolisch | Колиш
N Chiodini | Кьодини
N McConnell | Макконнелл
N Bilguer | Бильгер
N Foltys | Фолтыс
N Behting | Бетинг
N Diepstraten | Дипстратен
N Morgado | Моргадо
N Svedenborg | Сведенборг
N Strautins | Страутиньш
N Mlotkowski | Млотковский
N Delmar | Делмар
N Klein | Клейн
N Locock | Локок
N Karklins | Карклиньш
N Martinovsky | Мартиновский
N Moody | Муди
N Konstantinopolsky | Константинопольский
N Schulze | Шульце
N Müller | Мюллер
N Nikitin | Никитин
N Vukovic | Вукович
N Benima | Бенима
N Shumov | Шумов
N Hanneken | Ханнекен
N Haxo | Аксо
N Vitzthum | Фицтум
N Braune | Брауне
N Gottschall | Готтшаль
N Malaniuk | Малинюк
N Ranken | Ранкен
N Blake | Блейк
N Metger | Метгер
N Kostić | Костич
N Lucchini | Луккини
N Jerome | Джером
N Rousseau | Руссо
N Hicken | Хикен
N Hirschbach | Гиршбах
N Pavlov | Павлов
N Vasquez | Васкес
N Fontaine | Фонтен
N Dufresne | Дюфрен
N Johner | Йонер
N Richardson | Ричардсон
N Sanders | Сандерс
N Waller | Уоллер
N Eisinger | Айзингер
N Mestel | Местел
N Moeller | Мёллер
N Therkatz | Теркац
N Aitken | Эйткен
N Holzhausen | Хольцхаузен
N Nakhmanson | Нахмансон
N Walbrodt | Вальбродт
N Baird | Бэрд
N Loman | Ломан
N Perreux | Перро
N Yurdansky | Юрданский
N Gruber | Грубер
N Pincus | Пинкус
N Kurkin | Куркин
N Colman | Колман
N Yankovich | Янкович
N Suhle | Зуле
N Kevitz | Кевиц
N Lucena | Лусена
N Fricke | Фрикке
N Vinogradov | Виноградов
N Dyckhoff | Дикгоф
N Möhring | Мёринг
N Schönemann | Шёнеман
N Konikowski | Кониковский
N Nyholm | Нюхольм
N Minckwitz | Минквиц
N Mackenzie | Маккензи
N Brix | Брикс
N Møller | Мёллер
N Luther | Лютер
N Friess | Фрисс
N Harksen | Харксен
N Skipworth | Скипуорт
N Nenarokov | Ненароков
N Malkin | Малкин
N Martinez | Мартинес
N Balla | Балла
N Rosen | Розен
N Trajkovic | Трайкович
N Pilnik | Пильник
N Suetin | Суэтин
N Borisenko | Борисенко
N Gajewski | Гаевский
N Studier | Штудир
N Duthilleul | Дютийоль
N Stader | Штадер
N Holwell | Холуэлл
N Kaulich | Каулих
N Pietrowsky | Петровский
N Ritter | Риттер
N Ryder | Райдер
N Schlutter | Шлюттер
N Ciesielski | Чесельский
N Seidel | Зейдель
N Ziegler | Циглер
N Brombacher | Бромбахер
N Elbert | Эльберт
N Lamb | Лэмб
N Langeheinicke | Лангехайнике
N Pfrang | Пфранг
N Rosenberg | Розенберг
N Rasmussen | Расмуссен
N Sneiders | Снейдерс
N Shaviliuk | Шавилюк
N Hübsch | Хюбш
N Boyce | Бойс
N Malich | Малих
N Gusev | Гусев
N Krenosz | Креносз
N Bonet | Боне
N Soultanbeieff | Султанбеев
N Fazekas | Фазекаш
N Somov | Сомов
N Yefimov | Ефимов
N Billinger | Биллингер
N Christensen | Кристенсен
N Novikov | Новиков
N Saduleto | Садулето
N Schwartz | Шварц
N Godes | Годес
N Prianishenmo | Прянишенмо
N Miladinovic | Миладинович
N Junge | Юнге
N Koomen | Коомен
N Tolush | Толуш
N Schara | Шара
N Petursson | Петурссон
N Lilienthal | Лилиенталь
N Mikhalchishin | Михальчишин
N Romih | Ромих
N Kaidanov | Кайданов
N Reynolds | Рейнольдс
N Been | Беен
N Rochlin | Рохлин
N Heral | Гераль
N Goglidze | Гоглидзе
N Polgar | Полгар
N Nadanian | Наданян
N Devin | Девин
N Zagoryansky | Загорянский
N Döry | Дёри
N Monticelli | Монтичелли
N Andersson | Андерссон
N Marco | Марко
N Polovodin | Половодин
N Rashkovsky | Рашковский
N Farago | Фараго
N Buerger | Бюргер
N Timman | Тимман
N Tiviakov | Тивяков
N Shocron | Шокрон
N Remo | Ремо
N Macieja | Мацея | Мацеи
N Psakhis | Псахис
N Leko | Леко
N Benjamin | Бенджамин
N Kavalek | Кавалек
N Kramer | Крамер
N Pomar | Помар
N Burgess | Берджесс
N Bobotsov | Боботсов
N Ruban | Рубан
N Kozul | Козул
N Sokolov | Соколов
N Yepishin | Епишин
N Krasenkow | Красенков
N Zvjaginsev | Звягинцев
N Kahiko | Кахико
N Troger | Трёгер
N Adhiban | Адхибан
N Bradley | Брэдли
N Napolitano | Наполитано
N Duchamp | Дюшан
N Poli | Поли
N Felbecker | Фельбеккер
N Pozarek | Пожарек
N Liedmann | Лидман
N Stummer | Штуммер
N Maddigan | Мэддиган
N Schnepper | Шнеппер
N Berg | Берг
N Przepiorka | Пшепюрка
N Bonsdorf | Бонсдорф
N Adler | Адлер
N Abonyi | Абоньи
N Weenink | Веенинк
N Mutkin | Муткин
N Hevendehl | Хевендель
N Hopton | Хоптон
N Janzen | Янцен
N Grivas | Гривас
N Raphael | Рафаэль
N Bladel | Бладель
N Winter | Винтер
N Brandics | Брандич
N Vehre | Фере
N Wheeler | Уилер
N Matovinsky | Матовинский
N Antal | Антал
N Fuller | Фуллер
N Petruccioli | Петруччоли
N Jorge | Хорхе
N Boehnke | Бёнке
N Gubinsky | Губинский
N Melts | Мельтс
N Banker | Банкер
N Buckley | Бакли
N Vavra | Ваура
N O'Sullivan | О’Салливан
N Haakert | Хакерт
N Dunworthy | Дануорти
N Mittenberger | Миттенбергер
N Weersel | Веерсел
N Toikkanen | Тойкканен
N Edinburgh | Эдинбург
N Masi | Мази
N Reifir | Рейфир
N Alien | Чужой | Чужого
N Perlis | Перлис
N Nanu | Нану
N Coles | Коулс
N Frederico | Фредерико
N Gaw-Paw | Гау-Пау | Гау-Пау
N Sherzer | Шерцер
N Christiansen | Кристиансен
N Gary | Гари
N Haag | Хааг
N Kantscher | Канчер
N Baeuerle | Бойерле
N Hecht | Хехт
N Reefschläger | Рефшлегер
N Shirov-Anand | Широв — Ананд | Широва — Ананда
N Brodsky | Бродский
N Jones | Джонс
N Vistaneckis | Вистанецкис
N Chatard | Шатар
N Kondratiyev | Кондратьев
N Wallis | Уоллис
N Walkerling | Уокерлинг
N Mellon | Меллон
N Miguel | Мигель
N Khan | Хан
N Denker | Денкер
N Lichtenhein | Лихтенгейн
N Walthoffen | Вальтгофен
N Mafia | мафия | мафии
N Bonsch-Osmolovsky | Бонч-Осмоловский | Бонч-Осмоловского
N Kolisch | Колиш
N Blackmar-Diemer | Блэкмар — Димер | Блэкмара — Димера
N Wagner-Zwitersch | Вагнер — Цвитерш | Вагнера — Цвитерша
N Gibbins | Гиббинс
N Weidenhagen | Вайденхаген
N Rhamphorhynchus | Рамфоринх | Рамфоринха
N Pteranodon | Птеранодон | Птеранодона
N Quetzalcoatlus | Кецалькоатль | Кецалькоатля
N Siroccopteryx | Сирокоптерикс | Сирокоптерикса
N Austriadactylus | Австриадактиль | Австриадактиля
N Halloween | Хэллоуин
N Mujannah | Муджанна
N Anhanguera | Анхангуэра
N Mokele | Мокеле
N Mbembe | Мбембе
N Gibbon | гиббон | гиббона
N Nightingale | соловей | соловья
`;

const PHRASES = `
P Closed | закрытый вариант | yopiq variant
P Amazon Attack | атака «Амазонка» | «Amazonka» hujumi
P Queen Fianchetto Variation | вариант с ферзевым фианкетто | farzin fiankettosi varianti
P Kingside Fianchetto | королевское фианкетто | qirol qanotida fianketto
P Sicilian Knight Variation | сицилианский вариант с конём | sitsiliya ot varianti
P Bayonet Attack | штыковая атака | nayza hujumi
P Vienna Hybrid | венский гибрид | Vena gibridi
P Modern Bishop's Opening | современный дебют слона | zamonaviy fil debyuti
P Pseudo-Catalan | псевдокаталонское начало | soxta katalon
P Semi-Slav | полуславянская защита | yarim slavyan himoyasi
P Check Variation | вариант с шахом | shoh varianti
P Reversed Alekhine | защита Алехина в обращении | teskari ranglar bilan Alyoxin himoyasi
P Sicilian Invitation | сицилианское приглашение | sitsiliya taklifi
P Queen's Indian Variation | новоиндийский вариант | farzin hind varianti
P King's Indian Formation | староиндийское построение | qirol hind tuzilmasi
P King's Indian Attack | староиндийская атака | qirol hind hujumi
P King's Knight Variation | вариант королевского коня | qirol oti varianti
P King's English | королевско-английский вариант | qirol ingliz varianti
P Benoni-Indian Defense | бенони-индийская защита | Benoni-hind himoyasi
P Omega Gambit | гамбит «Омега» | «Omega» gambiti
P Raptor Variation | вариант «Раптор» | «Raptor» varianti
P Yugoslav | югославский вариант | Yugoslaviya varianti
P Lion's Cave | логово льва | sher iniga
P Lion's Claw | коготь льва | sher panjasi
P De Bruycker Defense | защита де Брёйкера | De Bruycker himoyasi
P von Hennig Gambit | гамбит фон Хеннига | von Hennig gambiti
P von Popiel Gambit | гамбит фон Попеля | von Popiel gambiti
P Chameleon Variation | вариант «Хамелеон» | «Xameleon» varianti
P Grand Prix Attack | атака «Гран-при» | «Gran-pri» hujumi
P Normal | обычный вариант | odatiy variant
P Early Deviations | ранние отклонения | erta chetlanishlar
P Bishop Check Line | линия с шахом слоном | fil bilan shoh liniyasi
P Double Spanish | двойная испанская партия | ikki tomonlama Ispan partiyasi
P Noah's Ark Trap | ловушка «Ноев ковчег» | «Nuh kemasi» tuzog‘i
P Two Knights System | система двух коней | ikki ot tizimi
P Neo-Catalan Declined | неокаталонское начало (отказанное) | neokatalon (rad etilgan)
P Fool's Mate | детский мат (мат дурака) | ahmoq mati
P Beginner's Trap | ловушка для новичков | yangi boshlovchilar tuzog‘i
P Reversed Rat | «Крыса» в обращении | teskari ranglar bilan «Kalamush»
P Reversed Brooklyn Defense | бруклинская защита в обращении | teskari ranglar bilan Bruklin himoyasi
P Reversed Modern Defense | современная защита в обращении | teskari ranglar bilan zamonaviy himoya
P Reversed Norwegian Defense | норвежская защита в обращении | teskari ranglar bilan Norvegiya himoyasi
P Shy Attack | робкая атака | uyatchan hujum
P Double Grob | двойной Гроб | ikki tomonlama Grob
P Coca-Cola Gambit | гамбит «Кока-кола» | «Koka-kola» gambiti
P Grob Gambit Declined | гамбит Гроба (отказанный) | Grob gambiti (rad etilgan)
P Rooks Swap Line | линия с разменом ладей | ruhlar almashinuvi liniyasi
P Bugayev Advance Variation | вариант Бугаева с продвижением | Bugayev ilgarilash varianti
P Van Kuijk Gambit | гамбит ван Кёйка | Van Kuijk gambiti
P Open | открытый вариант | ochiq variant
P Classical | классический вариант | klassik variant
P Central | центральный вариант | markaziy variant
P Eastern | восточный вариант | sharqiy variant
P Western | западный вариант | g‘arbiy variant
P Austrian | австрийский вариант | avstriya varianti
P Fianchetto | фианкетто | fianketto
P Double Fianchetto | двойное фианкетто | ikki tomonlama fianketto
P Sicilian | сицилианский вариант | sitsiliya varianti
P Main Line | главная линия | asosiy liniya
P Modern Main Line | современная главная линия | zamonaviy asosiy liniya
P Giuoco Pianissimo | джуоко пьяниссимо | juoko pianissimo
P Giuoco Piano | джуоко пиано | juoko piano
P Two Knights Defense | защита двух коней | ikki ot himoyasi
P Two Knights Variation | вариант двух коней | ikki ot varianti
P Two Knights Attack | атака двух коней | ikki ot hujumi
P Three Knights Variation | вариант трёх коней | uch ot varianti
P Three Knights | три коня | uch ot
P Four Knights Variation | вариант четырёх коней | to‘rt ot varianti
P Four Pawns Attack | атака четырёх пешек | to‘rt piyoda hujumi
P Two Pawns Attack | атака двух пешек | ikki piyoda hujumi
P King's English Variation | королевско-английский вариант | qirol ingliz varianti
P King's Indian Variation | староиндийский вариант | qirol hind varianti
P Queen's Indian Formation | новоиндийское построение | farzin hind tuzilmasi
P Queen's Knight Variation | вариант ферзевого коня | farzin oti varianti
P King's Pawn Line | линия королевской пешки | qirol piyodasi liniyasi
P Bishop's Gambit | гамбит слона | fil gambiti
P King's Knight's Gambit | гамбит королевского коня | qirol oti gambiti
P Poisoned Pawn Variation | вариант с отравленной пешкой | zaharlangan piyoda varianti
P Retreat Variation | вариант с отступлением | chekinish varianti
P Knight Variation | вариант с конём | ot varianti
P Knight Defense | защита конём | ot himoyasi
P Bishop Attack | атака слоном | fil hujumi
P Pin Variation | вариант со связкой | bog‘lash varianti
P Maróczy Bind | построение Мароци | Maróczy tuzilmasi
P Semi-Tarrasch Defense | улучшенная защита Тарраша | yarim Tarrasch himoyasi
P Semi-Slav Defense | полуславянская защита | yarim slavyan himoyasi
P Cambridge Springs Defense | защита Кембридж-Спрингс | Kembrij-Springs himoyasi
P Cambridge Springs Variation | вариант Кембридж-Спрингс | Kembrij-Springs varianti
P St. George Defense | защита Святого Георгия | Avliyo Georgiy himoyasi
P New York System | нью-йоркская система | Nyu-York tizimi
P La Bourdonnais Variation | вариант Лабурдонне | La Bourdonnais varianti
P Van der Wiel Attack | атака ван дер Виля | Van der Wiel hujumi
P Rio de Janeiro Variation | вариант Рио-де-Жанейро | Rio-de-Janeyro varianti
P Buenos Aires Variation | вариант Буэнос-Айрес | Buenos-Ayres varianti
P Mar del Plata Variation | вариант Мар-дель-Плата | Mar-del-Plata varianti
P Monte Carlo Variation | вариант Монте-Карло | Monte-Karlo varianti
P Fort Knox Variation | вариант Форт-Нокс | Fort-Noks varianti
P Allgaier | гамбит Альгайера | Allgaier gambiti
P Kieseritzky | гамбит Кизерицкого | Kieseritzky gambiti
P Austrian Attack | австрийская атака | avstriya hujumi
P English Attack | английская атака | ingliz hujumi
P Yugoslav Attack | югославская атака | yugoslaviya hujumi
P Fianchetto Defense | защита с фианкетто | fianketto himoyasi
P Fianchetto Line | линия с фианкетто | fianketto liniyasi
P Fianchetto Variation | вариант с фианкетто | fianketto varianti
P Exchange Line | разменная линия | almashinuv liniyasi
P London Defensive System | лондонская защитная система | London himoya tizimi
P Endgame Variation | эндшпильный вариант | endshpil varianti
P Wayward Queen Attack | атака блуждающего ферзя | adashgan farzin hujumi
P Early b3 | ранний b3 | erta b3
P Lion Variation | вариант «Лев» | «Sher» varianti
P Old Benoni | старая защита Бенони | eski Benoni
P Old Indian | староиндийская (старая индийская) защита | eski hind himoyasi
P Reversed Grünfeld | защита Грюнфельда в обращении | teskari ranglar bilan Gryunfeld
P Reversed Closed Sicilian | закрытая сицилианская в обращении | teskari ranglar bilan yopiq sitsiliya
P Accelerated Dragon | ускоренный дракон | tezlashtirilgan Ajdar
P Hyperaccelerated Dragon | сверхускоренный дракон | o‘ta tezlashtirilgan Ajdar
P English Rat | английская крыса | ingliz Kalamushi
P Anti-Berlin Variation | антиберлинский вариант | anti-berlin varianti
P Anti-Grünfeld | анти-Грюнфельд | anti-Gryunfeld
P Anti-Philidor | анти-Филидор | anti-Filidor
P Anti-Sveshnikov Variation | анти-Свешников | anti-Sveshnikov varianti
P Anti-Benoni Variation | анти-Бенони | anti-Benoni varianti
P Modern Variations | современные варианты | zamonaviy variantlar
P Spike Variation | вариант «Шип» | «Tikan» varianti
P Edge Variation | краевой вариант | chekka varianti
P Hedgehog Variation | вариант «Ёж» | «Tipratikan» varianti
P Dragon Variation | вариант дракона | Ajdar varianti
P Dragon | дракон | Ajdar
`;

function parse(): { dict: Record<string, Word>; phrases: Record<string, { ru: string; uz: string }> } {
  const dict: Record<string, Word> = {};
  const phrases: Record<string, { ru: string; uz: string }> = {};
  for (const block of [HEADS, STATUS, ADJ, NOUNS, NAMES, PHRASES]) {
    for (const line of block.split('\n')) {
      const m = line.match(/^([HASONP]) (.+)$/);
      if (!m) continue;
      const f = m[2].split('|').map((x) => x.trim());
      const key = f[0];
      switch (m[1]) {
        case 'H':
          dict[key] = { k: 'head', ru: f[1], g: f[2] as 'm', uz: f[3], uzPoss: f[4] };
          break;
        case 'S':
          dict[key] = { k: 'status', ru: f[1], uz: f[2], fixed: f[3] === 'fixed' };
          break;
        case 'A':
          dict[key] = { k: 'adj', ru: f[1], uz: f[2], uzNoun: f[3] === 'n' };
          break;
        case 'O':
          dict[key] = { k: 'noun', ru: f[1], g: f[2] as 'm', uz: f[3], gen: f[4] };
          break;
        case 'N':
          dict[key] = { k: 'name', ru: f[1], gen: f[2] };
          break;
        case 'P':
          phrases[key] = { ru: f[1], uz: f[2] };
          break;
      }
    }
  }
  return { dict, phrases };
}

const parsed = parse();
export const VARIATION_DICT = parsed.dict;
export const VARIATION_PHRASES = parsed.phrases;
