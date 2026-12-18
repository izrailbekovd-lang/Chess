import { useRef, useState } from 'react';
import { BOARD_THEMES } from '../components/Board';
import { downloadText, readFileText, today } from '../lib/files';
import { restoreSeeds } from '../lib/seedLoader';
import { exportBackup, importBackup, resetProgress, updateSettings, useStore, type BoardTheme, type ThemeMode } from '../lib/store';

const THEME_NAMES: Record<BoardTheme, string> = { brown: 'Классика', green: 'Зелёная', blue: 'Голубая', gray: 'Серая' };

export default function Settings() {
  const settings = useStore((s) => s.settings);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const onImport = async (f?: File | null) => {
    if (!f) return;
    try {
      const text = await readFileText(f);
      if (!confirm('Восстановить резервную копию? Текущая библиотека и прогресс будут заменены.')) return;
      const st = importBackup(text);
      setMsg({ ok: true, text: `Резервная копия восстановлена: дебютов — ${Object.keys(st.openings).length}, записей истории — ${st.history.length}.` });
    } catch (e) {
      setMsg({ ok: false, text: 'Не удалось прочитать файл: ' + (e as Error).message });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const Toggle = ({ k, label }: { k: 'showCoords' | 'showDests' | 'animations' | 'sound'; label: string }) => (
    <label className="check">
      <input type="checkbox" checked={settings[k]} onChange={(e) => updateSettings({ [k]: e.target.checked })} />
      {label}
    </label>
  );

  return (
    <div className="page narrow">
      <h1>Настройки</h1>

      <div className="card form">
        <h2>Оформление</h2>
        <label>
          Тема
          <div className="segmented">
            {(['system', 'light', 'dark'] as ThemeMode[]).map((t) => (
              <button key={t} className={settings.theme === t ? 'on' : ''} onClick={() => updateSettings({ theme: t })}>
                {t === 'system' ? 'Как в системе' : t === 'light' ? '☀ Светлая' : '☾ Тёмная'}
              </button>
            ))}
          </div>
        </label>
        <label>
          Цвет доски
          <div className="row gap wrap">
            {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((t) => (
              <button
                key={t}
                className={`swatch ${settings.boardTheme === t ? 'on' : ''}`}
                onClick={() => updateSettings({ boardTheme: t })}
                title={THEME_NAMES[t]}
                aria-label={THEME_NAMES[t]}
              >
                <span style={{ background: BOARD_THEMES[t].light }} />
                <span style={{ background: BOARD_THEMES[t].dark }} />
                <span style={{ background: BOARD_THEMES[t].dark }} />
                <span style={{ background: BOARD_THEMES[t].light }} />
              </button>
            ))}
          </div>
        </label>
        <Toggle k="showDests" label="Подсвечивать доступные ходы" />
        <Toggle k="showCoords" label="Показывать координаты" />
        <Toggle k="animations" label="Анимация ходов" />
        <Toggle k="sound" label="Звуки" />
      </div>

      <div className="card form">
        <h2>Резервная копия</h2>
        <p className="muted small">Все данные хранятся только в этом браузере. Сохраните копию библиотеки и прогресса в файл, чтобы перенести их на другое устройство.</p>
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => downloadText(`debuty-backup-${today()}.json`, exportBackup(), 'application/json')}>
            ⬇ Скачать резервную копию
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
          <button className="btn" onClick={() => fileRef.current?.click()}>⬆ Восстановить из файла</button>
        </div>
        {msg && <div className={`feedback ${msg.ok ? 'fb-ok' : 'fb-error'}`}>{msg.text}</div>}
      </div>

      <div className="card form">
        <h2>Данные</h2>
        <div className="row gap wrap">
          <button
            className="btn"
            onClick={() => {
              const n = restoreSeeds();
              setMsg({ ok: true, text: n ? `Добавлено стандартных дебютов: ${n}` : 'Все стандартные дебюты уже есть в библиотеке.' });
            }}
          >
            ↺ Вернуть стандартные дебюты
          </button>
          <button
            className="btn danger-ghost"
            onClick={() => {
              if (confirm('Сбросить весь прогресс и историю тренировок? Библиотека дебютов сохранится.')) {
                resetProgress();
                setMsg({ ok: true, text: 'Прогресс сброшен.' });
              }
            }}
          >
            Сбросить прогресс
          </button>
        </div>
      </div>

      <div className="card form">
        <h2>Установка на телефон</h2>
        <p className="small">
          <b>iPhone (Safari):</b> кнопка «Поделиться» → «На экран „Домой“».<br />
          <b>Android (Chrome):</b> меню ⋮ → «Установить приложение» или «Добавить на главный экран».<br />
          После первого открытия приложение работает и без интернета.
        </p>
      </div>
    </div>
  );
}
