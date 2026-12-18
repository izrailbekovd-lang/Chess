import { useRef, useState } from 'react';
import { BOARD_THEMES } from '../components/Board';
import { downloadText, readFileText, today } from '../lib/files';
import { restoreSeeds } from '../lib/seedLoader';
import { navigate } from '../lib/router';
import { exportBackup, importBackup, lastSaveError, resetProgress, setProfile, updateSettings, useStore, type BoardTheme, type ThemeMode } from '../lib/store';
import { LANGS, storeErrorText, useT, type Dict } from '../i18n';

type Note =
  | { k: 'restored'; openings: number; history: number }
  | { k: 'readFailed'; error: unknown }
  | { k: 'seeds'; n: number }
  | { k: 'reset' };

function noteText(t: Dict, n: Note): string {
  switch (n.k) {
    case 'restored':
      return t.restored(n.openings, n.history);
    case 'readFailed':
      return t.readFailed(storeErrorText(t, n.error));
    case 'seeds':
      return n.n ? t.seedsAdded(n.n) : t.seedsAllPresent;
    case 'reset':
      return t.progressReset;
  }
}

export default function Settings() {
  const settings = useStore((s) => s.settings);
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<Note | null>(null);

  const onImport = async (f?: File | null) => {
    if (!f) return;
    try {
      const text = await readFileText(f);
      if (!confirm(t.confirmRestore)) return;
      const st = importBackup(text);
      setMsg({ k: 'restored', openings: Object.keys(st.openings).length, history: st.history.length });
    } catch (e) {
      setMsg({ k: 'readFailed', error: e });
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
      <h1>{t.settingsTitle}</h1>

      <div className="card form">
        <h2>{t.language}</h2>
        <div className="segmented" role="group" aria-label={t.language} data-testid="settings-lang">
          {LANGS.map((l) => (
            <button key={l.code} lang={l.code} className={settings.lang === l.code ? 'on' : ''} aria-pressed={settings.lang === l.code} onClick={() => updateSettings({ lang: l.code })}>
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card form">
        <h2>{t.appearance}</h2>
        <label>
          {t.theme}
          <div className="segmented">
            {(['system', 'light', 'dark'] as ThemeMode[]).map((m) => (
              <button key={m} className={settings.theme === m ? 'on' : ''} onClick={() => updateSettings({ theme: m })}>
                {m === 'system' ? t.themeSystem : m === 'light' ? t.themeLight : t.themeDark}
              </button>
            ))}
          </div>
        </label>
        <label>
          {t.boardColor}
          <div className="row gap wrap">
            {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((b) => (
              <button
                key={b}
                className={`swatch ${settings.boardTheme === b ? 'on' : ''}`}
                onClick={() => updateSettings({ boardTheme: b })}
                title={t.boardThemes[b]}
                aria-label={t.boardThemes[b]}
              >
                <span style={{ background: BOARD_THEMES[b].light }} />
                <span style={{ background: BOARD_THEMES[b].dark }} />
                <span style={{ background: BOARD_THEMES[b].dark }} />
                <span style={{ background: BOARD_THEMES[b].light }} />
              </button>
            ))}
          </div>
        </label>
        <Toggle k="showDests" label={t.optShowDests} />
        <Toggle k="showCoords" label={t.optShowCoords} />
        <Toggle k="animations" label={t.optAnimations} />
        <Toggle k="sound" label={t.optSound} />
      </div>

      <div className="card form">
        <h2>{t.trainingSettings}</h2>
        <label>
          {t.newPerDayLabel}
          <select className="input" value={settings.newPerDay} onChange={(e) => updateSettings({ newPerDay: Number(e.target.value) })} data-testid="new-per-day">
            {[0, 5, 10, 15, 20, 30].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <small className="muted">{t.newPerDayHint}</small>
        </label>
        <div className="row gap wrap">
          <button className="btn" onClick={() => navigate('learn')}>{t.openLessons}</button>
          <button className="btn ghost" onClick={() => { setProfile({ onboarded: false }); navigate(''); }}>{t.replayOnboarding}</button>
        </div>
      </div>

      <div className="card form">
        <h2>{t.storageTitle}</h2>
        <p className="small">{t.storageText}</p>
        {lastSaveError() && <div className="feedback fb-error">{t.saveFailed(lastSaveError()!)}</div>}
      </div>

      <div className="card form">
        <h2>{t.backupTitle}</h2>
        <p className="muted small">{t.backupHelp}</p>
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => downloadText(`debutatlas-backup-${today()}.json`, exportBackup(), 'application/json')}>
            {t.backupDownload}
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
          <button className="btn" onClick={() => fileRef.current?.click()}>{t.backupRestore}</button>
        </div>
        {msg && <div className={`feedback ${msg.k === 'readFailed' ? 'fb-error' : 'fb-ok'}`}>{noteText(t, msg)}</div>}
      </div>

      <div className="card form">
        <h2>{t.dataTitle}</h2>
        <div className="row gap wrap">
          <button
            className="btn"
            onClick={() => {
              const n = restoreSeeds();
              setMsg({ k: 'seeds', n });
            }}
          >
            {t.restoreSeeds}
          </button>
          <button
            className="btn danger-ghost"
            onClick={() => {
              if (confirm(t.confirmReset)) {
                resetProgress();
                setMsg({ k: 'reset' });
              }
            }}
          >
            {t.resetProgress}
          </button>
        </div>
      </div>

      <div className="card form">
        <h2>{t.installTitle}</h2>
        <p className="small"><b>{t.installAndroid}</b> {t.installAndroidText}</p>
        <p className="small"><b>{t.installIphone}</b> {t.installIphoneText}</p>
        <p className="small"><b>{t.installDesktop}</b> {t.installDesktopText}</p>
        <p className="small muted">{t.installOffline}</p>
      </div>
    </div>
  );
}
